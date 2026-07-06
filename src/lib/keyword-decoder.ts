/**
 * Keyword Decoder — bir keyword'de zirvedeki uygulamaların NEDEN orada olduğunu
 * ve indirmelerini nasıl aldıklarını gerçek scrape verisiyle çözer.
 *
 * Örnek soru: "iptv kelimesinde bu app nasıl 10M indirme almış, neden 1. sırada?"
 * Cevap: başlık/metadata eşleşmesi + indirme hacmi + rating kütlesi + tazelik +
 * günlük indirme hızı gibi gerçek sinyallerin app bazında dökümü.
 */

import store from 'app-store-scraper'
import { cachedSearch, cachedApp, cachedSuggest, findMyRank, runInBatches, extractWords } from '@/lib/gplay'
import { cacheGet, cacheSet, cacheThrough } from '@/lib/cache'
import { CACHE_KEYS, CACHE_TTL } from '@/lib/cache-keys'
import { geminiJson, getGeminiClient, sleep } from '@/lib/gemini'
import type { PlayAppDetail, PlaySearchResult } from '@/types/scraper'
import type {
  DecodedApp,
  IosTopApp,
  KeywordDecoderAiInsights,
  KeywordDecoderResult,
  KeywordMarket,
  MyAppComparison,
  TitleMatchType,
} from '@/types/keyword-decoder'

export interface DecodeKeywordParams {
  keyword: string
  country?: string
  lang?: string
  /** Kendi app'in — sıralaman ve top 10 ile farkların gösterilir */
  myAppId?: string
}

const TOP_DETAIL_COUNT = 8
const NEWCOMER_AGE_DAYS = 548 // ~18 ay
const FRESH_UPDATE_DAYS = 60

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n))
}

function normalize(text: string): string {
  return (text || '').toLowerCase().replace(/\s+/g, ' ').trim()
}

function daysSince(ts?: number | string | null): number | null {
  if (!ts) return null
  const t = typeof ts === 'number' ? ts : parseLocalizedDate(ts)
  if (t === null || !Number.isFinite(t) || t <= 0) return null
  const days = Math.floor((Date.now() - t) / 86_400_000)
  return days >= 0 ? days : null
}

/** tr/de/es/fr/pt ay adları → ay indeksi (gplay `released` alanı pazar diline göre lokalize gelir) */
const MONTH_PREFIXES: Array<[string, number]> = [
  ['oca', 0], ['jan', 0], ['ene', 0], ['janv', 0],
  ['şub', 1], ['feb', 1], ['fev', 1], ['févr', 1],
  ['mar', 2], ['mär', 2], ['mrz', 2],
  ['nis', 3], ['apr', 3], ['abr', 3], ['avr', 3],
  ['may', 4], ['mai', 4],
  ['haz', 5], ['jun', 5], ['juin', 5],
  ['tem', 6], ['jul', 6], ['juil', 6],
  ['ağu', 7], ['aug', 7], ['ago', 7], ['aoû', 7],
  ['eyl', 8], ['sep', 8], ['set', 8],
  ['eki', 9], ['oct', 9], ['okt', 9], ['out', 9],
  ['kas', 10], ['nov', 10],
  ['ara', 11], ['dec', 11], ['dez', 11], ['déc', 11], ['dic', 11],
]

function parseLocalizedDate(raw: string): number | null {
  const native = Date.parse(raw)
  if (Number.isFinite(native)) return native

  const m = raw.toLowerCase().match(/(\d{1,2})?\s*([\p{L}]{3,})\.?\s*(\d{1,2})?,?\s*(\d{4})/u)
  if (!m) return null
  const day = Number(m[1] ?? m[3] ?? 1)
  const year = Number(m[4])
  const monthWord = m[2]
  const hit = MONTH_PREFIXES.find(([p]) => monthWord.startsWith(p))
  if (!hit || !year) return null
  const t = new Date(year, hit[1], clamp(day || 1, 1, 28)).getTime()
  return Number.isFinite(t) ? t : null
}

function analyzeTitleMatch(title: string, keyword: string): { match: TitleMatchType; position: number | null } {
  const t = normalize(title)
  const k = normalize(keyword)
  if (!t || !k) return { match: 'none', position: null }

  const idx = t.indexOf(k)
  if (idx >= 0) {
    const wordsBefore = t.slice(0, idx).split(/\s+/).filter(Boolean).length
    return { match: 'exact', position: wordsBefore + 1 }
  }

  const kwTokens = extractWords(k)
  const titleTokens = new Set(extractWords(t))
  const hit = kwTokens.findIndex((w) => titleTokens.has(w))
  if (hit >= 0) return { match: 'partial', position: null }
  return { match: 'none', position: null }
}

function countMentions(text: string, keyword: string): number {
  const t = normalize(text)
  const k = normalize(keyword)
  if (!t || !k) return 0
  let count = 0
  let idx = t.indexOf(k)
  while (idx >= 0) {
    count++
    idx = t.indexOf(k, idx + k.length)
  }
  return count
}

function fmtCompact(n?: number | null): string {
  if (!n) return '0'
  if (n >= 1e9) return (n / 1e9).toFixed(1).replace(/\.0$/, '') + 'Mr'
  if (n >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M'
  if (n >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K'
  return String(Math.round(n))
}

function median(nums: number[]): number {
  if (!nums.length) return 0
  const sorted = [...nums].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2)
}

/** App bazında keyword hakimiyet skoru (0-100) — sıralama sinyallerinin ağırlıklı toplamı */
function computeDominance(app: DecodedApp): number {
  let score = 0
  if (app.titleMatch === 'exact') score += app.titlePosition === 1 ? 30 : 24
  else if (app.titleMatch === 'partial') score += 12
  if (app.summaryMatch) score += 8
  if (app.firstParagraphMatch) score += 4
  score += clamp(app.descriptionMentions, 0, 6) // açıklama yoğunluğu max 6 puan

  const installs = app.minInstalls ?? 0
  if (installs > 0) score += clamp((Math.log10(installs) / 8) * 26, 0, 26) // 100M → 26p

  const ratings = app.ratings ?? 0
  if (ratings > 0) score += clamp((Math.log10(ratings) / 6.5) * 14, 0, 14)

  if (app.updatedDaysAgo !== null) {
    if (app.updatedDaysAgo <= 30) score += 8
    else if (app.updatedDaysAgo <= FRESH_UPDATE_DAYS) score += 5
    else if (app.updatedDaysAgo <= 180) score += 2
  }
  if ((app.score ?? 0) >= 4.2) score += 4
  return clamp(Math.round(score), 0, 100)
}

/** "Neden bu sırada" — gerçek veriden Türkçe sürücü listesi */
function buildRankDrivers(app: DecodedApp, keyword: string): string[] {
  const d: string[] = []

  if (app.titleMatch === 'exact') {
    d.push(
      app.titlePosition === 1
        ? `Başlık "${keyword}" ile başlıyor — en güçlü sıralama sinyali`
        : `Başlıkta "${keyword}" birebir geçiyor (${app.titlePosition}. kelimeden itibaren)`
    )
  } else if (app.titleMatch === 'partial') {
    d.push(`Başlıkta "${keyword}" kelimelerinden en az biri geçiyor`)
  } else {
    d.push(`Başlıkta keyword yok — sıralamayı hacim/marka gücüyle alıyor`)
  }

  if (app.summaryMatch) d.push('Kısa açıklamada keyword mevcut — indexleme desteği')
  if (app.descriptionMentions > 0) {
    d.push(
      `Uzun açıklamada ${app.descriptionMentions} kez geçiyor${app.firstParagraphMatch ? ' (ilk paragraf dahil)' : ''}`
    )
  }

  if (app.minInstalls) {
    d.push(`${fmtCompact(app.minInstalls)}+ indirme — hacim, sıralamayı besleyen ana döngü`)
  }
  if (app.installsPerDay && app.installsPerDay >= 10) {
    d.push(
      `Günde ~${fmtCompact(app.installsPerDay)} indirme hızı (yaş: ${
        app.ageDays ? (app.ageDays / 365).toFixed(1) : '?'
      } yıl) — Google bu momentumu ödüllendirir`
    )
  }
  if (app.ratings && app.ratings >= 1000) {
    d.push(`${fmtCompact(app.ratings)} puanlama${app.score ? ` (★${app.score.toFixed(1)})` : ''} — sosyal kanıt kütlesi`)
  }
  if (app.updatedDaysAgo !== null && app.updatedDaysAgo <= FRESH_UPDATE_DAYS) {
    d.push(`Son ${app.updatedDaysAgo} günde güncellendi — aktif geliştirme sinyali`)
  } else if (app.updatedDaysAgo !== null && app.updatedDaysAgo > 365) {
    d.push(`${Math.round(app.updatedDaysAgo / 30)} aydır güncellenmemiş — buna rağmen sırada (hacim taşıyor)`)
  }
  if (app.ageDays !== null && app.ageDays <= NEWCOMER_AGE_DAYS) {
    d.push(`Görece yeni app (~${Math.round(app.ageDays / 30)} aylık) — bu keyword hâlâ yeni girişe açık`)
  }
  if (app.hasVideo) d.push('Store sayfasında tanıtım videosu var — dönüşüm optimizasyonu')
  if (!app.free) d.push('Ücretli app — indirme başına gelir modeli')

  return d.slice(0, 7)
}

function toDecodedApp(rank: number, detail: PlayAppDetail, keyword: string): DecodedApp {
  const { match, position } = analyzeTitleMatch(detail.title, keyword)
  const description = detail.description || ''
  const firstParagraph = description.split(/\n{2,}|\r\n\r\n/)[0] || ''
  const ageDays = daysSince(detail.released)
  const minInstalls = detail.minInstalls
  const installsPerDay =
    ageDays && ageDays > 30 && minInstalls ? Math.round(minInstalls / ageDays) : null

  const app: DecodedApp = {
    rank,
    appId: detail.appId,
    title: detail.title,
    developer: detail.developer,
    icon: detail.icon,
    score: detail.score,
    ratings: detail.ratings,
    installs: detail.installs,
    minInstalls,
    genre: detail.genre,
    free: detail.free !== false,
    offersIAP: detail.offersIAP,
    adSupported: detail.adSupported,
    releasedAt: detail.released,
    ageDays,
    updatedDaysAgo: daysSince(detail.updated),
    installsPerDay,
    titleMatch: match,
    titlePosition: position,
    summaryMatch: countMentions(detail.summary || '', keyword) > 0 ||
      extractWords(keyword).some((w) => normalize(detail.summary || '').includes(w)),
    descriptionMentions: countMentions(description, keyword),
    firstParagraphMatch: countMentions(firstParagraph, keyword) > 0,
    hasVideo: !!detail.video,
    screenshotCount: detail.screenshots?.length ?? 0,
    dominanceScore: 0,
    rankDrivers: [],
  }
  app.dominanceScore = computeDominance(app)
  app.rankDrivers = buildRankDrivers(app, keyword)
  return app
}

function buildMarket(apps: DecodedApp[], totalResults: number): KeywordMarket {
  const n = apps.length || 1
  const exact = apps.filter((a) => a.titleMatch === 'exact').length
  const partial = apps.filter((a) => a.titleMatch === 'partial').length
  const installs = apps.map((a) => a.minInstalls ?? 0)
  const totalInstalls = installs.reduce((s, x) => s + x, 0)
  const top3Installs = installs.slice(0, 3).reduce((s, x) => s + x, 0)
  const avgInstalls = Math.round(totalInstalls / n)
  const medianRatings = median(apps.map((a) => a.ratings ?? 0))
  const avgScore = apps.length
    ? Math.round((apps.reduce((s, a) => s + (a.score ?? 0), 0) / n) * 10) / 10
    : 0
  const newcomers = apps.filter((a) => a.ageDays !== null && a.ageDays <= NEWCOMER_AGE_DAYS).length
  const fresh = apps.filter(
    (a) => a.updatedDaysAgo !== null && a.updatedDaysAgo <= FRESH_UPDATE_DAYS
  ).length

  // Zorluk: başlık doygunluğu + hacim barajı + rating barajı + tazelik baskısı − yeni giren bonusu
  let difficulty = 0
  difficulty += (exact / n) * 35
  difficulty += avgInstalls > 0 ? clamp((Math.log10(avgInstalls) / 7.5) * 30, 0, 30) : 0
  difficulty += medianRatings > 0 ? clamp((Math.log10(medianRatings) / 6) * 20, 0, 20) : 0
  difficulty += (fresh / n) * 15
  difficulty -= newcomers * 3
  difficulty = clamp(Math.round(difficulty), 5, 98)

  // Fırsat: zorluk tersinden + pazar genişliği (muhafazakar)
  const breadth = clamp(totalResults, 0, 100) / 100
  const opportunity = clamp(Math.round((100 - difficulty) * 0.75 + breadth * 15 + newcomers * 2), 5, 95)

  const difficultyLabel =
    difficulty >= 75 ? 'Çok zor' : difficulty >= 55 ? 'Zor' : difficulty >= 35 ? 'Orta' : 'Girilebilir'
  const opportunityLabel =
    opportunity >= 70 ? 'Yüksek fırsat' : opportunity >= 45 ? 'Orta fırsat' : 'Düşük fırsat'

  return {
    totalResults,
    analyzedTopCount: apps.length,
    exactTitleMatchesTop: exact,
    partialTitleMatchesTop: partial,
    avgMinInstallsTop: avgInstalls,
    medianRatingsTop: medianRatings,
    avgScoreTop: avgScore,
    installConcentrationTop3: totalInstalls > 0 ? Math.round((top3Installs / totalInstalls) * 100) : 0,
    newcomersTop: newcomers,
    recentlyUpdatedTop: fresh,
    difficulty,
    difficultyLabel,
    opportunity,
    opportunityLabel,
  }
}

/** Top applerin ortak paydaları — "kazanma formülü" */
function buildSuccessFormula(apps: DecodedApp[], market: KeywordMarket, keyword: string): string[] {
  const f: string[] = []
  const n = apps.length || 1

  if (market.exactTitleMatchesTop >= n * 0.6) {
    f.push(
      `İlk ${n} app'in ${market.exactTitleMatchesTop} tanesi "${keyword}" kelimesini başlıkta birebir taşıyor — bu keyword'de başlık eşleşmesi giriş bileti`
    )
  } else if (market.exactTitleMatchesTop <= n * 0.3) {
    f.push(
      `İlk ${n} app'ten sadece ${market.exactTitleMatchesTop} tanesi başlıkta birebir eşleşiyor — başlığına "${keyword}" ekleyerek hızlı avantaj alabilirsin`
    )
  }

  const firstWord = apps.filter((a) => a.titlePosition === 1).length
  if (firstWord >= 2) f.push(`${firstWord} app başlığına doğrudan "${keyword}" ile başlıyor — pozisyon 1 ağırlığı yüksek`)

  if (market.avgMinInstallsTop >= 1_000_000) {
    f.push(
      `Top ${n} ortalaması ${fmtCompact(market.avgMinInstallsTop)}+ indirme — hacim çarkı dönüyor: indirme → sıralama → daha çok indirme. Doğrudan head keyword yerine önce long-tail ile hacim biriktir`
    )
  }
  if (market.installConcentrationTop3 >= 70) {
    f.push(`İndirmelerin %${market.installConcentrationTop3}'i ilk 3 app'te — pazar tekelleşmiş, uzun kuyruk stratejisi şart`)
  } else if (market.installConcentrationTop3 > 0 && market.installConcentrationTop3 <= 50) {
    f.push(`İndirme dağılımı görece dengeli (top 3 payı %${market.installConcentrationTop3}) — orta sıralar da anlamlı trafik alıyor`)
  }

  const velocityApps = apps.filter((a) => (a.installsPerDay ?? 0) >= 100)
  if (velocityApps.length) {
    const maxV = Math.max(...velocityApps.map((a) => a.installsPerDay ?? 0))
    f.push(`Zirvedekiler günde ~${fmtCompact(maxV)} indirmeye kadar hız tutturuyor — momentum bu keyword'ün ana yakıtı`)
  }
  if (market.recentlyUpdatedTop >= n * 0.6) {
    f.push(`${market.recentlyUpdatedTop}/${n} app son ${FRESH_UPDATE_DAYS} günde güncellendi — düzenli release burada hijyen faktörü`)
  }
  if (market.newcomersTop > 0) {
    f.push(`Top ${n} içinde ${market.newcomersTop} app 18 aydan genç — doğru metadata + hız ile bu listeye girilebiliyor`)
  }
  const withVideo = apps.filter((a) => a.hasVideo).length
  if (withVideo >= n * 0.5) f.push(`${withVideo}/${n} app tanıtım videosu kullanıyor — dönüşüm oranı (CVR) yarışı da var`)

  return f.slice(0, 7)
}

function buildEntryPlan(
  apps: DecodedApp[],
  market: KeywordMarket,
  keyword: string,
  suggestions: string[],
  myApp: MyAppComparison | null
): string[] {
  const plan: string[] = []
  const longTails = suggestions.filter((s) => normalize(s) !== normalize(keyword)).slice(0, 4)

  if (myApp && myApp.titleMatch !== 'exact') {
    plan.push(`Başlığına "${keyword}" birebir yerleştir (30 karakter limiti içinde) — top listede standart bu`)
  } else if (!myApp && market.exactTitleMatchesTop >= market.analyzedTopCount * 0.5) {
    plan.push(`Başlık ve kısa açıklamaya "${keyword}" birebir yerleştir — zirvedekilerin ortak paydası`)
  }

  if (longTails.length) {
    plan.push(
      `Önce long-tail'den sıra al: ${longTails.map((s) => `"${s}"`).join(', ')} — head keyword'den önce bu aramalarda ilk 10'a gir`
    )
  }

  if (market.difficulty >= 55) {
    plan.push(
      `"${keyword}" head keyword'ü için hacim barajı ${fmtCompact(market.avgMinInstallsTop)}+ seviyesinde — ilk 2-4 hafta indirme hızı (kampanya/tanıtım) olmadan ilk sayfaya çıkma beklentisi kurma`
    )
  }

  plan.push(
    `Uzun açıklamanın ilk paragrafına "${keyword}" + fayda cümlesi ekle, toplamda 3-5 doğal geçiş hedefle (stuffing yapma)`
  )

  const medianR = market.medianRatingsTop
  if (medianR >= 1000) {
    plan.push(
      `Rating kütlesi biriktir: top listenin medyanı ${fmtCompact(medianR)} puanlama — in-app review prompt'unu doğru ana (başarılı kullanım sonrası) bağla`
    )
  }
  if (market.recentlyUpdatedTop >= market.analyzedTopCount * 0.5) {
    plan.push('2-4 haftada bir release çıkar — bu keyword\'de tazelik sinyali aktif olarak ödüllendiriliyor')
  }
  const withVideo = apps.filter((a) => a.hasVideo).length
  if (withVideo >= market.analyzedTopCount * 0.5) {
    plan.push('Store sayfana kısa tanıtım videosu ekle — rakiplerin çoğunda var, CVR farkı sıralamaya yansıyor')
  }
  plan.push('7 gün sonra bu analizi tekrarla ve sıra değişimini Keyword Tracker\'a ekle')

  return plan.slice(0, 8)
}

function buildMyComparison(
  myDetail: PlayAppDetail,
  myRank: number | null,
  apps: DecodedApp[],
  keyword: string
): MyAppComparison {
  const me = toDecodedApp(myRank ?? 999, myDetail, keyword)
  const n = apps.length || 1
  const gaps: string[] = []

  const exact = apps.filter((a) => a.titleMatch === 'exact').length
  if (me.titleMatch !== 'exact' && exact >= n * 0.5) {
    gaps.push(`Başlığında "${keyword}" yok — top ${n}'in ${exact} tanesinde birebir var`)
  }
  if (!me.summaryMatch) gaps.push('Kısa açıklamanda keyword geçmiyor')
  if (me.descriptionMentions === 0) gaps.push('Uzun açıklamanda keyword hiç geçmiyor — indexlenme şansı çok düşük')

  const medInstalls = median(apps.map((a) => a.minInstalls ?? 0))
  if ((me.minInstalls ?? 0) < medInstalls / 10 && medInstalls > 0) {
    gaps.push(
      `İndirme farkı: sen ${fmtCompact(me.minInstalls)} — top liste medyanı ${fmtCompact(medInstalls)}. Head keyword yerine önce long-tail`
    )
  }
  const medRatings = median(apps.map((a) => a.ratings ?? 0))
  if ((me.ratings ?? 0) < medRatings / 10 && medRatings > 0) {
    gaps.push(`Puanlama farkı: sen ${fmtCompact(me.ratings)} — medyan ${fmtCompact(medRatings)}`)
  }
  if (me.updatedDaysAgo !== null && me.updatedDaysAgo > FRESH_UPDATE_DAYS) {
    const freshCount = apps.filter((a) => (a.updatedDaysAgo ?? 999) <= FRESH_UPDATE_DAYS).length
    if (freshCount >= n * 0.5) gaps.push(`Son güncellemen ${me.updatedDaysAgo} gün önce — rakiplerin ${freshCount}/${n}'i taze`)
  }
  const withVideo = apps.filter((a) => a.hasVideo).length
  if (!me.hasVideo && withVideo >= n * 0.5) gaps.push(`Videon yok — top listenin ${withVideo}/${n}'inde var`)
  if (gaps.length === 0) gaps.push('Metadata tarafında büyük eksik yok — fark hacim ve momentum tarafında')

  return {
    appId: me.appId,
    title: me.title,
    icon: me.icon,
    myRank,
    dominanceScore: me.dominanceScore,
    titleMatch: me.titleMatch,
    summaryMatch: me.summaryMatch,
    descriptionMentions: me.descriptionMentions,
    minInstalls: me.minInstalls,
    ratings: me.ratings,
    gaps: gaps.slice(0, 7),
  }
}

async function fetchIosTop(keyword: string, country: string, lang: string): Promise<IosTopApp[]> {
  try {
    const results = await cacheThrough(
      `${CACHE_KEYS.keywordDecoder(keyword, country, lang)}:ios`,
      CACHE_TTL.SEARCH,
      () => store.search({ term: keyword, num: 10, country, lang })
    )
    return (results || []).slice(0, 10).map((r, i) => ({
      rank: i + 1,
      appId: String(r.id),
      title: r.title,
      developer: r.developer,
      icon: r.icon,
      score: r.score,
      titleMatch: analyzeTitleMatch(r.title, keyword).match,
    }))
  } catch (err) {
    console.warn('[keyword-decoder] App Store araması başarısız:', err instanceof Error ? err.message : err)
    return []
  }
}

const AI_SYSTEM = `Sen bir ASO (App Store Optimization) analistisin. SADECE sana verilen gerçek scrape verisini kullan.
KURALLAR:
- Verilmeyen hiçbir sayı, app adı veya olgu UYDURMA. Emin olmadığın yerde "veri yok" de.
- Cevaplar Türkçe, somut ve app'e özel olsun; generic ASO tavsiyesi verme.
- Her açıklama veri noktasına referans versin (indirme, başlık eşleşmesi, yaş, hız, rating).
- JSON dışında hiçbir şey yazma.`

async function fetchAiInsights(
  keyword: string,
  country: string,
  market: KeywordMarket,
  apps: DecodedApp[],
  suggestions: string[],
  myApp: MyAppComparison | null
): Promise<KeywordDecoderAiInsights | null> {
  if (!getGeminiClient()) return null

  const appLines = apps.map((a) =>
    JSON.stringify({
      rank: a.rank,
      appId: a.appId,
      title: a.title,
      installs: a.minInstalls,
      installsPerDay: a.installsPerDay,
      ratings: a.ratings,
      score: a.score,
      ageDays: a.ageDays,
      updatedDaysAgo: a.updatedDaysAgo,
      titleMatch: a.titleMatch,
      titlePosition: a.titlePosition,
      summaryMatch: a.summaryMatch,
      descriptionMentions: a.descriptionMentions,
      hasVideo: a.hasVideo,
      free: a.free,
      genre: a.genre,
    })
  )

  const prompt = `KEYWORD: "${keyword}" (ülke: ${country})
PAZAR: ${JSON.stringify(market)}
AUTOCOMPLETE ÖNERİLERİ (gerçek Play verisi): ${JSON.stringify(suggestions)}
TOP APPLER (gerçek scrape):
${appLines.join('\n')}
${myApp ? `BENİM APP'İM: ${JSON.stringify(myApp)}` : 'BENİM APP\'İM: belirtilmedi'}

GÖREV — şu JSON'u üret:
{
  "successStory": "Bu keyword'de zirvedekiler indirmelerini NASIL aldı? Veriye dayalı 3-5 cümlelik hikaye: hangi mekanizma çalışıyor (başlık eşleşmesi mi, hacim çarkı mı, momentum mu, marka mı)? '${keyword}' arayan kullanıcı kime, neden gidiyor?",
  "appExplanations": [{ "appId": "...", "why": "Bu app'in bu sırada olmasının veriye dayalı 1-2 cümlelik açıklaması" }] // ilk 5 app için,
  "entryStrategy": ["Bu pazara girmek isteyen bir app için sıralı 4-6 somut adım — verilen pazar verisine dayalı, hangi eşikleri geçmesi gerektiğini sayıyla söyle"],
  "longTailIdeas": ["autocomplete + app başlıklarından türetilmiş 4-8 gerçekçi long-tail keyword — sadece verilen veriden türet"]
}`

  const raw = await geminiJson<Partial<KeywordDecoderAiInsights>>(prompt, AI_SYSTEM)
  if (!raw?.successStory) return null

  const knownIds = new Set(apps.map((a) => a.appId))
  return {
    successStory: raw.successStory,
    appExplanations: (raw.appExplanations || []).filter((e) => e?.appId && knownIds.has(e.appId)).slice(0, 6),
    entryStrategy: (raw.entryStrategy || []).filter(Boolean).slice(0, 6),
    longTailIdeas: (raw.longTailIdeas || []).filter(Boolean).slice(0, 8),
  }
}

export async function decodeKeyword(params: DecodeKeywordParams): Promise<KeywordDecoderResult> {
  const keyword = params.keyword.trim()
  const country = (params.country || 'tr').toLowerCase()
  const lang = (params.lang || 'tr').toLowerCase()
  const myAppId = params.myAppId?.trim() || undefined

  const cacheKey = CACHE_KEYS.keywordDecoder(keyword, country, lang, myAppId)
  const cached = await cacheGet<KeywordDecoderResult>(cacheKey)
  if (cached) return { ...cached, fromCache: true }

  // 1) Arama sonuçları + autocomplete + iOS paralel
  const [searchResults, suggestions, iosTop] = await Promise.all([
    cachedSearch({ term: keyword, country, lang, num: 100 }),
    cachedSuggest(keyword, country, lang).catch(() => [] as string[]),
    fetchIosTop(keyword, country, lang),
  ])

  if (!searchResults.length) {
    throw new Error(`"${keyword}" için Play Store'da sonuç bulunamadı (ülke: ${country})`)
  }

  const myRank = findMyRank(searchResults as PlaySearchResult[], myAppId)

  // 2) Top N detay (batch — IP block riskine karşı sınırlı paralellik)
  const topIds = searchResults.slice(0, TOP_DETAIL_COUNT).map((r) => r.appId)
  const details = await runInBatches(topIds, 4, (appId) =>
    cachedApp({ appId, country, lang }).catch(async () => {
      await sleep(1200)
      return cachedApp({ appId, country, lang }).catch(() => null)
    })
  )

  const apps: DecodedApp[] = []
  details.forEach((detail, i) => {
    if (detail) apps.push(toDecodedApp(i + 1, detail, keyword))
  })
  if (!apps.length) throw new Error('Top uygulama detayları alınamadı — birkaç dakika sonra tekrar deneyin')

  // 3) Benim app'im (opsiyonel)
  let myApp: MyAppComparison | null = null
  let myAppNotice: string | undefined
  if (myAppId) {
    const myDetail = await cachedApp({ appId: myAppId, country, lang }).catch(() => null)
    if (myDetail) {
      myApp = buildMyComparison(myDetail, myRank, apps, keyword)
    } else {
      myAppNotice = `"${myAppId}" detayı çekilemedi — paket adı doğru mu? App bu ülkede (${country}) yayında olmayabilir.${
        myRank ? ` Yine de aramada #${myRank} sırada görünüyor.` : ''
      }`
    }
  }

  // 4) Heuristik analiz
  const market = buildMarket(apps, searchResults.length)
  const successFormula = buildSuccessFormula(apps, market, keyword)
  const entryPlan = buildEntryPlan(apps, market, keyword, suggestions, myApp)

  const demandInterpretation = suggestions.length >= 4
    ? `Play autocomplete "${keyword}" için ${suggestions.length} öneri veriyor — aktif aranan bir terim, türev aramalar gerçek talep`
    : suggestions.length > 0
      ? `Autocomplete ${suggestions.length} öneri veriyor — orta seviye arama talebi`
      : 'Autocomplete önerisi yok — talep düşük olabilir veya terim çok niş'

  // 5) AI katmanı (opsiyonel)
  const aiAvailable = !!getGeminiClient()
  const aiInsights = await fetchAiInsights(keyword, country, market, apps, suggestions, myApp)

  const result: KeywordDecoderResult = {
    success: true,
    keyword,
    country,
    lang,
    analyzedAt: new Date().toISOString(),
    aiAvailable,
    fallbackMode: aiAvailable && !aiInsights,
    market,
    apps,
    successFormula,
    demandSignals: { suggestions: suggestions.slice(0, 10), interpretation: demandInterpretation },
    entryPlan,
    myApp,
    ...(myAppNotice ? { myAppNotice } : {}),
    iosTop,
    dataSources: [
      'google-play-scraper (top 100 arama + app detayları)',
      'play-autocomplete',
      ...(iosTop.length ? ['app-store-scraper (iOS top 10)'] : []),
      ...(aiInsights ? ['gemini'] : []),
    ],
    aiInsights,
  }

  await cacheSet(cacheKey, result, CACHE_TTL.KEYWORD_DECODER)
  return result
}
