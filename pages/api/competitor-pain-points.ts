import type { NextApiRequest, NextApiResponse } from 'next'
import { withApiHandler, sendJson } from '@/lib/api-handler'
import { cachedApp, cachedReviews } from '@/lib/gplay'
import { geminiJson } from '@/lib/gemini'
import { ValidationError } from '@/lib/errors'

const PAIN_BUCKETS = [
  {
    key: 'paywall_pricing',
    label: 'Fiyat / Paywall',
    regex: /pay|paid|subscri|price|cost|money|expensive|premium|trial|refund|charge|free|unlock|purchase|ücret|para|abonelik|pahalı/i,
  },
  {
    key: 'crash_buffering',
    label: 'Çökme / Donma / Buffer',
    regex: /crash|freeze|buffer|lag|slow|black screen|stuck|close|bug|error|not working|fail|stop|load|donma|kasma|çök|hata|açılmıyor/i,
  },
  {
    key: 'epg_guide',
    label: 'EPG / Yayın Akışı',
    regex: /epg|guide|tv guide|schedule|program|sync|time shift|catchup|catch-up|yayın akışı|rehber/i,
  },
  {
    key: 'vod_series',
    label: 'Film / Dizi / Altyazı',
    regex: /vod|movie|series|episode|subtitle|resume|watch history|film|dizi|altyazı/i,
  },
  {
    key: 'tv_remote_ui',
    label: 'TV Kumanda / Arayüz',
    regex: /remote|d-pad|dpad|android tv|firestick|fire tv|interface|ui|ux|layout|navigate|scroll|font|small|kumanda|arayüz/i,
  },
  {
    key: 'playlist_login',
    label: 'M3U / Xtream Giriş',
    regex: /m3u|xtream|playlist|login|url|portal|parse|import|mac|stalker|liste|giriş/i,
  },
  {
    key: 'ads_spam',
    label: "Reklam Spam'i",
    regex: /\bad\b|\bads\b|advert|popup|pop-up|spam|reklam/i,
  },
] as const

interface Snippet {
  score: number
  text: string
  date?: string | number
}

interface CompetitorPainResult {
  appId: string
  title: string
  score?: number
  installs?: string
  totalSampled: number
  negativeCount: number
  buckets: Record<string, { count: number; examples: Snippet[] }>
  error?: string
}

async function handler(req: NextApiRequest, res: NextApiResponse) {
  const {
    competitors,
    myAppName = 'Setbox IPTV Player',
    country = 'us',
    lang = 'en',
  } = req.body as {
    competitors?: string[]
    myAppName?: string
    country?: string
    lang?: string
  }

  const cleanIds = Array.isArray(competitors)
    ? [...new Set(competitors.map((s) => String(s).trim().toLowerCase()).filter(Boolean))].slice(0, 5)
    : []

  if (cleanIds.length === 0) {
    throw new ValidationError('En az 1 rakip package name girin (maks. 5)')
  }

  const results: CompetitorPainResult[] = await Promise.all(
    cleanIds.map(async (appId) => {
      try {
        const [app, reviews] = await Promise.all([
          cachedApp({ appId, country, lang }).catch(() => null),
          cachedReviews({ appId, country, lang, sort: 2, num: 100 }),
        ])

        const negatives = reviews.filter((r) => Number(r.score) <= 3 && r.text && r.text.trim().length > 10)
        const buckets: Record<string, { count: number; examples: Snippet[] }> = {}

        for (const b of PAIN_BUCKETS) {
          buckets[b.key] = { count: 0, examples: [] }
        }

        for (const rev of negatives) {
          for (const b of PAIN_BUCKETS) {
            if (b.regex.test(rev.text)) {
              buckets[b.key].count += 1
              if (buckets[b.key].examples.length < 4) {
                buckets[b.key].examples.push({
                  score: rev.score,
                  text: rev.text.slice(0, 260),
                  date: rev.date,
                })
              }
            }
          }
        }

        return {
          appId,
          title: app?.title || appId,
          score: app?.score,
          installs: app?.installs,
          totalSampled: reviews.length,
          negativeCount: negatives.length,
          buckets,
        }
      } catch (err) {
        return {
          appId,
          title: appId,
          totalSampled: 0,
          negativeCount: 0,
          buckets: Object.fromEntries(PAIN_BUCKETS.map((b) => [b.key, { count: 0, examples: [] }])),
          error: err instanceof Error ? err.message : 'Yorumlar alınamadı',
        }
      }
    })
  )

  const totals = PAIN_BUCKETS.map((b) => {
    const count = results.reduce((sum, r) => sum + (r.buckets[b.key]?.count || 0), 0)
    const sampleQuotes = results
      .flatMap((r) =>
        (r.buckets[b.key]?.examples || []).map((ex) => `[${r.title}] (${ex.score}★) ${ex.text}`)
      )
      .slice(0, 4)
    return { key: b.key, label: b.label, count, sampleQuotes }
  }).sort((a, b) => b.count - a.count)

  const fallbackHooks = [
    'Reklamsız ve Kesintisiz 4K Yayın Deneyimi',
    'QR ile 10 Saniyede M3U & Xtream Kurulumu',
    'Donmayan Donanım Hızlandırmalı Oynatıcı',
    'TV Kumandasına Özel Akıcı EPG Rehberi',
    'Gizli Abonelik Tuzağı Yok — Şeffaf Deneyim',
  ]
  const fallbackActions = [
    'Xtream/M3U URL girişindeki boşluk ve eğik çizgi hatalarını otomatik temizle',
    'Telefondan QR okutup TV’ye playlist gönderme özelliğini öne çıkar',
    'Düşük RAM’li Android TV kutularında donma ve EPG yükleme hızını optimize et',
    'Canlı yayın ortasında tam ekran reklam gösterme — rakiplerin en büyük 1★ sebebi bu',
    'İlk açılışta içerik olmadığını net anlatıp yanlış beklenti kaynaklı 1★ yorumları kes',
  ]

  let screenshotHooks = fallbackHooks
  let productActions = fallbackActions
  let aiAvailable = false

  const prompt = `Sen acımasız bir Google Play büyüme ve ürün stratejistisin.
"${myAppName}" uygulaması için rakiplerin 1-3 yıldızlı gerçek Play Store şikayet verileri aşağıdadır:

ŞİKAYET KÜMELERİ (sıralı):
${totals
  .map(
    (t) =>
      `- ${t.label}: ${t.count} şikayet\n  Örnekler:\n${t.sampleQuotes.map((q) => `    * ${q}`).join('\n')}`
  )
  .join('\n')}

GÖREV:
1. Rakiplerin adını ASLA geçirmeden, bu şikayetleri doğrudan hedef alan 5 adet kısa ve vurucu Play Store ekran görüntüsü başlığı (screenshotHooks — Türkçe veya EN kısa başlık, max 7 kelime) üret.
2. "${myAppName}" ürün ekibinin bu şikayetlerden kullanıcı çalmak için hemen yapması gereken 5 somut ürün/UX aksiyonu (productActions — Türkçe) yaz.

Sadece geçerli JSON döndür:
{
  "screenshotHooks": ["...", "...", "...", "...", "..."],
  "productActions": ["...", "...", "...", "...", "..."]
}`

  const ai = await geminiJson<{ screenshotHooks?: string[]; productActions?: string[] }>(prompt)
  if (ai?.screenshotHooks?.length || ai?.productActions?.length) {
    aiAvailable = true
    if (ai.screenshotHooks?.length) screenshotHooks = ai.screenshotHooks.slice(0, 5)
    if (ai.productActions?.length) productActions = ai.productActions.slice(0, 5)
  }

  sendJson(res, {
    country,
    lang,
    competitors: results,
    totals,
    screenshotHooks,
    productActions,
    aiAvailable,
  })
}

export default withApiHandler(handler, { methods: ['POST'], routeName: 'competitor-pain-points' })
