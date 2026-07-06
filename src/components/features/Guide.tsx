'use client'

import { useEffect, useMemo, useState } from 'react'
import Layout from '@/components/layout/Layout'

const STORAGE_KEY = 'aso-plan-v1'

interface TaskDef {
  id: string
  title: string
  sub?: string
}

const ALL_TASKS: Record<string, TaskDef[]> = {
  faz1: [
    { id: 't1', title: `Keyword Decoder'da ana kelimemi ve tüm autocomplete önerilerini analiz ettim`, sub: 'Her birinin zorluk/fırsat skorunu not aldım' },
    { id: 't2', title: '1 ana + 4 long-tail kelimemi seçtim ve bir yere yazdım', sub: `Hepsi zorluk <55 ve uygulamamla gerçekten alakalı` },
    { id: 't3', title: `5 kelimeyi Keyword Tracker'a ekledim`, sub: 'Başlangıç sıralarım kaydedildi — ilerlemeyi buradan ölçeceğim' },
  ],
  faz2: [
    { id: 't4', title: 'Yeni başlığımı yazdım (30 kr): marka + ana kelime + long-tail parçası', sub: `Metadata Optimizer'dan A/B varyasyonları alıp en iyisini seçtim` },
    { id: 't5', title: 'Kısa açıklamayı yazdım (80 kr): 1-2 long-tail + net fayda cümlesi' },
    { id: 't6', title: 'Uzun açıklamayı yazdım: ilk paragrafta ana kelime, her long-tail 2-4 kez, madde işaretli özellikler' },
    { id: 't7', title: `Play Console'dan güncelleyip incelemeye gönderdim`, sub: 'Tarihi not ettim — 7 gün dokunmak yok' },
    { id: 't8', title: '(iOS varsa) Subtitle + 100 karakterlik keyword alanını doldurdum' },
  ],
  faz3: [
    { id: 't9', title: 'Top 5 rakibin mağaza sayfasını inceledim, notlar aldım' },
    { id: 't10', title: `İlk 3 ekran görüntümü "büyük fayda yazısı + ekran" formülüyle yeniledim` },
    { id: 't11', title: `İkonumu 48px'te ve rakip ikonların yanında test ettim` },
    { id: 't12', title: '(Opsiyonel) 15-30 sn tanıtım videosu ekledim' },
  ],
  faz4: [
    { id: 't13', title: `In-App Review'u uygulamaya ekledim, "başarı ânı" tetikleyicisini bağladım` },
    { id: 't14', title: 'Mevcut tüm cevapsız yorumlara cevap yazdım', sub: 'Bundan sonra haftalık rutinin parçası' },
    { id: 't15', title: `Yorum Madencisi'nden en sık 3 şikayeti çıkardım, sürüm planına ekledim` },
  ],
  faz5: [
    { id: 't16', title: 'Reklam kararımı verdim (ver / bekle / gerek yok) — Faz 2-3 bitmeden vermiyorum' },
    { id: 't17', title: '(Verdiysem) Google Ads uygulama kampanyasını kurdum: $10-20/gün, tCPI boş, 2 hafta dokunmak yok' },
    { id: 't18', title: `(iOS varsa) Apple Search Ads Advanced'te long-tail exact match kampanyası açtım` },
    { id: 't19', title: `14. gün: CPI + Keyword Tracker sıralarını değerlendirdim, devam/revize kararı verdim` },
  ],
  faz6: [
    { id: 't20', title: 'Nişimde video çeken 5 YouTube kanalı buldum ve ulaştım' },
    { id: 't21', title: '2 toplulukta (forum/Telegram/Reddit) aktif olmaya başladım' },
    { id: 't22', title: 'Tek sayfalık web sitemi yayınladım (mağaza linkiyle)' },
    { id: 't23', title: 'Takvime tekrarlayan hatırlatma koydum: her 3 haftada bir sürüm' },
  ],
  faz7: [
    { id: 't24', title: 'Haftalık 30 dakikalık ASO rutinimi takvime koydum (her Salı)' },
    { id: 't25', title: 'İlk haftalık kontrolümü yaptım ve tek bir değişiklik kararı aldım' },
  ],
}

const TOTAL_TASKS = Object.values(ALL_TASKS).reduce((s, t) => s + t.length, 0)

const TOC = [
  { href: '#faz0', n: 'Başla', label: 'Büyük resim: sistem nasıl çalışıyor', d: '5 dk okuma' },
  { href: '#faz1', n: 'Faz 1', label: 'Kelimeleri seç', d: 'Gün 1-2' },
  { href: '#faz2', n: 'Faz 2', label: 'Kelimeleri yerleştir (asıl iş burada)', d: 'Gün 2-4' },
  { href: '#faz3', n: 'Faz 3', label: 'Mağaza sayfanı satışa hazırla', d: 'Gün 4-7' },
  { href: '#faz4', n: 'Faz 4', label: 'Puan & yorum motorunu kur', d: 'Sürekli' },
  { href: '#faz5', n: 'Faz 5', label: 'Reklam: ne zaman, nasıl, kaç para', d: 'Gün 14+' },
  { href: '#faz6', n: 'Faz 6', label: 'Reklamsız büyüme kanalları', d: 'Sürekli' },
  { href: '#faz7', n: 'Faz 7', label: 'Ölç, düzelt, tekrarla', d: 'Her hafta' },
  { href: '#takvim', n: 'Ek A', label: '30 günlük takvim', d: '' },
  { href: '#yapma', n: 'Ek B', label: 'Asla yapma listesi (ban riski)', d: '' },
  { href: '#sozluk', n: 'Ek C', label: 'Mini sözlük', d: '' },
]

const GLOSSARY: Array<[string, string]> = [
  ['ASO', 'App Store Optimization — mağaza aramalarında üst sıraya çıkma işinin tamamı.'],
  ['Head keyword', `Tek kelimelik dev arama ("iptv"). Çok trafik, çok rekabet.`],
  ['Long-tail', `Uzun ve spesifik arama ("m3u iptv player türkçe"). Az trafik, az rekabet, yüksek niyet.`],
  ['CVR', 'Conversion rate — sayfanı görenlerin yüzde kaçının indirdiği. Görseller bunu belirler.'],
  ['CPI', `Cost per install — reklamda 1 indirmenin sana maliyeti.`],
  ['tCPI', `Google Ads'e "indirme başına en fazla şu kadar harca" hedefi vermek.`],
  ['CPT', `Apple Search Ads'te tıklama başına teklif.`],
  ['Autocomplete', 'Mağaza arama kutusunun tamamlama önerileri — gerçek talebin en dürüst göstergesi.'],
  ['Stuffing', 'Kelimeyi anlamsızca tekrar etmek. Sıralama cezası sebebi.'],
  ['Momentum', 'Kısa sürede artan indirme hızı — mağazaların en sevdiği sinyal.'],
]

/* ---------- küçük yapı taşları ---------- */

function SectionHead({ eyebrow, title, id }: { eyebrow: string; title: string; id: string }) {
  return (
    <div id={id} style={{ borderBottom: '2px solid var(--accent)', paddingBottom: 10, marginTop: 36, marginBottom: 16, scrollMarginTop: 20 }}>
      <div style={{ fontSize: 11, letterSpacing: 1.2, textTransform: 'uppercase', color: 'var(--accent)', fontWeight: 700 }}>{eyebrow}</div>
      <h2 style={{ fontSize: 20, color: 'var(--text)', margin: '4px 0 0' }}>{title}</h2>
    </div>
  )
}

function InfoCard({ label, color, children }: { label: string; color: string; children: React.ReactNode }) {
  const dim = color === 'var(--warn)' ? 'var(--warn-dim)' : color === 'var(--red)' ? 'var(--red-dim)' : color === 'var(--blue)' ? 'var(--blue-dim)' : 'var(--accent-dim)'
  return (
    <div className="card" style={{ borderColor: color, background: dim, margin: '14px 0' }}>
      <div style={{ fontSize: 11, letterSpacing: 1, textTransform: 'uppercase', fontWeight: 700, color, marginBottom: 8 }}>{label}</div>
      <div style={{ fontSize: 13, color: 'var(--text)', lineHeight: 1.7 }}>{children}</div>
    </div>
  )
}

function Steps({ items }: { items: Array<{ title: string; sub: string; extra?: React.ReactNode }> }) {
  return (
    <ol style={{ listStyle: 'none', padding: 0, display: 'grid', gap: 10, margin: '14px 0' }}>
      {items.map((s, i) => (
        <li key={i} className="card" style={{ display: 'grid', gridTemplateColumns: '34px 1fr', gap: 12, padding: '12px 14px', margin: 0 }}>
          <span style={{ fontFamily: 'var(--mono)', fontWeight: 700, fontSize: 15, color: 'var(--bg)', background: 'var(--accent)', width: 28, height: 28, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', marginTop: 2 }}>{i + 1}</span>
          <div>
            <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text)' }}>{s.title}</div>
            <div style={{ fontSize: 12.5, color: 'var(--muted)', lineHeight: 1.6, marginTop: 2 }}>{s.sub}</div>
            {s.extra}
          </div>
        </li>
      ))}
    </ol>
  )
}

function Bullets({ items }: { items: React.ReactNode[] }) {
  return (
    <ul style={{ paddingLeft: 18, display: 'grid', gap: 7, margin: '10px 0' }}>
      {items.map((it, i) => (
        <li key={i} style={{ fontSize: 13, color: 'var(--text)', lineHeight: 1.7 }}>{it}</li>
      ))}
    </ul>
  )
}

function P({ children }: { children: React.ReactNode }) {
  return <p style={{ fontSize: 13.5, color: 'var(--text)', lineHeight: 1.75, margin: '10px 0' }}>{children}</p>
}

function ConsolePath({ steps }: { steps: string[] }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, margin: '10px 0' }}>
      {steps.map((s, i) => (
        <span key={i} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ background: 'var(--bg)', border: '1px solid var(--border)', padding: '5px 11px', borderRadius: 8, fontWeight: 600, fontSize: 12.5, color: 'var(--text)' }}>{s}</span>
          {i < steps.length - 1 && <span style={{ color: 'var(--muted)' }}>→</span>}
        </span>
      ))}
    </div>
  )
}

/* ---------- ana bileşen ---------- */

export default function Guide() {
  const [checked, setChecked] = useState<Record<string, boolean>>({})
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    try {
      setChecked(JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'))
    } catch { /* boş başla */ }
    setLoaded(true)
  }, [])

  const done = useMemo(() => Object.values(checked).filter(Boolean).length, [checked])

  function toggle(id: string) {
    setChecked((prev) => {
      const next = { ...prev, [id]: !prev[id] }
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)) } catch { /* özel mod */ }
      return next
    })
  }

  function reset() {
    setChecked({})
    try { localStorage.removeItem(STORAGE_KEY) } catch { /* özel mod */ }
  }

  function Task({ t }: { t: TaskDef }) {
    const isOn = !!checked[t.id]
    return (
      <div
        className="card"
        style={{ display: 'flex', gap: 12, alignItems: 'flex-start', padding: '11px 14px', margin: '8px 0', opacity: isOn ? 0.55 : 1, cursor: 'pointer' }}
        onClick={() => toggle(t.id)}
      >
        <input
          type="checkbox"
          checked={isOn}
          onChange={() => toggle(t.id)}
          onClick={(e) => e.stopPropagation()}
          style={{ width: 18, height: 18, marginTop: 2, flex: 'none', accentColor: 'var(--accent)', cursor: 'pointer' }}
        />
        <div>
          <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text)', textDecoration: isOn ? 'line-through' : 'none' }}>{t.title}</div>
          {t.sub && <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 2 }}>{t.sub}</div>}
        </div>
      </div>
    )
  }

  function Tasks({ phase }: { phase: string }) {
    return <div>{ALL_TASKS[phase].map((t) => <Task key={t.id} t={t} />)}</div>
  }

  return (
    <Layout title="ASO Oyun Planı" badge={`${done}/${TOTAL_TASKS} görev`}>
      <div style={{ maxWidth: 860 }}>
        {/* İlerleme */}
        <div className="card" style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 14 }}>
          <span style={{ fontFamily: 'var(--mono)', fontSize: 13, color: 'var(--text)', whiteSpace: 'nowrap' }}>{done}/{TOTAL_TASKS} görev</span>
          <div style={{ flex: 1, height: 6, background: 'var(--border)', borderRadius: 3, overflow: 'hidden' }}>
            <div style={{ width: loaded ? `${(done / TOTAL_TASKS) * 100}%` : 0, height: '100%', background: 'var(--accent)', borderRadius: 3, transition: 'width .25s ease' }} />
          </div>
          <button className="btn btn-ghost" style={{ padding: '4px 10px', fontSize: 11 }} onClick={reset}>Sıfırla</button>
        </div>

        <P>
          Keyword Decoder sana <em>ne</em> yapman gerektiğini söyledi. Bu rehber <em>nasıl</em> yapacağını anlatıyor —
          hiç yapmamış biri için, adım adım, &quot;iptv&quot; örneği üzerinden. Görevleri işaretledikçe ilerlemen bu tarayıcıda kaydedilir.
        </P>

        {/* İçindekiler */}
        <div className="card" style={{ marginBottom: 8 }}>
          <div className="card-title">Plan — 7 Faz</div>
          <div style={{ display: 'grid', gap: 2 }}>
            {TOC.map((t) => (
              <a key={t.href} href={t.href} style={{ display: 'flex', gap: 10, alignItems: 'baseline', textDecoration: 'none', padding: '6px 8px', borderRadius: 6, color: 'var(--text)', fontSize: 13 }}>
                <span style={{ fontFamily: 'var(--mono)', color: 'var(--accent)', fontSize: 12, minWidth: 44 }}>{t.n}</span>
                <span>{t.label}</span>
                <span style={{ marginLeft: 'auto', color: 'var(--muted)', fontSize: 12 }}>{t.d}</span>
              </a>
            ))}
          </div>
        </div>

        {/* ===== FAZ 0 ===== */}
        <SectionHead id="faz0" eyebrow="Başlamadan Önce" title="Büyük resim: mağaza sıralaması bir çarktır" />
        <P>Google Play ve App Store&apos;da sıralama tek seferlik bir ayar değil, kendi kendini besleyen bir döngüdür:</P>

        <div style={{ margin: '16px 0' }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'stretch' }}>
            {[
              ['1 · Kelime', `doğru kelimeyi metadata'ya koy`],
              ['2 · Görünürlük', 'aramalarda çıkmaya başlarsın'],
              ['3 · İndirme', 'iyi sayfa = tıklayan indirir'],
              ['4 · Sıralama ↑', 'indirme + puan sıranı yükseltir'],
            ].map(([b, s], i, arr) => (
              <span key={b} style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 150 }}>
                <span style={{ flex: 1, background: 'var(--surface)', border: '1.5px solid var(--accent)', borderRadius: 10, padding: '10px 12px', textAlign: 'center' }}>
                  <b style={{ display: 'block', fontSize: 13, color: 'var(--text)' }}>{b}</b>
                  <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>{s}</span>
                </span>
                {i < arr.length - 1 && <span style={{ color: 'var(--accent)', fontWeight: 700 }}>→</span>}
              </span>
            ))}
          </div>
          <div style={{ margin: '10px 8px 0', border: '1.5px dashed var(--accent)', borderTop: 'none', borderRadius: '0 0 12px 12px', height: 20 }} />
          <div style={{ textAlign: 'center', fontSize: 12.5, color: 'var(--muted)', marginTop: 6 }}>
            …ve yükselen sıra daha fazla görünürlük getirir. Çark döner.
          </div>
          <div style={{ display: 'inline-block', marginTop: 12, background: 'var(--warn-dim)', border: '1px solid var(--warn)', borderRadius: 8, padding: '6px 12px', fontSize: 13, color: 'var(--text)' }}>
            ⚡ Reklam bu çarkı <strong>ilk iten</strong> güçtür — çarkın kendisi değil. Önce 1-4&apos;ü kur, sonra it.
          </div>
        </div>

        <P>
          Keyword Decoder&apos;da gördüğün tablo tam olarak bunu ölçüyor: &quot;iptv&quot;de 1. sıradaki app&apos;in 10M+ indirmesi ve
          115K puanı var — onun çarkı yıllardır dönüyor. Sen aynı kelimeye doğrudan saldıramazsın;{' '}
          <strong>çarkı küçük kelimelerde döndürmeye başlar, momentum biriktirir, sonra büyük kelimeye taşırsın.</strong>{' '}
          Bütün plan bu cümlenin üstüne kurulu.
        </P>

        <InfoCard label="Bu rehber boyunca örnek senaryo" color="var(--blue)">
          Uygulaman bir IPTV oynatıcı olsun. Keyword Decoder &quot;iptv&quot; için zorluk <span style={{ fontFamily: 'var(--mono)' }}>87/100</span> verdi
          (çok zor), autocomplete şunları döndürdü: <em>iptv stream player, iptv smarters pro, iptv player, m3u iptv</em>.
          Hedef: 30 günde long-tail kelimelerde ilk 10, 90 günde &quot;iptv player&quot;da ilk 20.
        </InfoCard>

        {/* ===== FAZ 1 ===== */}
        <SectionHead id="faz1" eyebrow="Faz 1 · Gün 1-2" title="Kelimeleri seç: 1 ana + 4 long-tail" />
        <P>
          <strong>Long-tail</strong>, tek kelimelik dev aramaların (&quot;iptv&quot;) daha uzun ve daha spesifik halleridir
          (&quot;m3u iptv player türkçe&quot;). Daha az aranır ama rekabeti çok düşüktür — ve oradan gelen kullanıcı tam senin aradığın kullanıcıdır.
        </P>

        <div style={{ display: 'grid', gap: 8, margin: '14px 0' }}>
          {[
            { w: '34%', bg: 'var(--red)', b: 'HEAD — "iptv"', s: 'zorluk 87 · 10M+ indirme barajı', note: `Burası final. 90 gün boyunca buraya girmeyi bekleme, sadece metadata'nda bulunsun.` },
            { w: '58%', bg: 'var(--warn)', b: 'MID — "iptv player"', s: 'zorluk ~60 · orta rekabet', note: `2. ay hedefi. Long-tail'lerden momentum gelince burada yükselirsin.` },
            { w: '86%', bg: 'var(--accent)', b: 'LONG-TAIL — "m3u iptv player türkçe"', s: 'zorluk <40 · az rakip', note: 'BURADAN BAŞLA. İlk indirmelerin ve ilk sıralamaların buradan gelecek.' },
          ].map((r) => (
            <div key={r.b} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ width: r.w, background: r.bg, color: '#0d0f12', height: 52, borderRadius: 8, display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '0 14px', flex: 'none' }}>
                <b style={{ fontSize: 13, lineHeight: 1.2 }}>{r.b}</b>
                <span style={{ fontSize: 11, opacity: 0.85 }}>{r.s}</span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.45 }}>{r.note}</div>
            </div>
          ))}
        </div>

        <h3 style={{ fontSize: 15, color: 'var(--text)', margin: '20px 0 6px' }}>Kelimeleri nereden bulacaksın — sırayla yap</h3>
        <Steps items={[
          { title: `Keyword Decoder'ı aç, ana kelimeni gir`, sub: `Araç sana autocomplete önerilerini listeliyor. Bunlar Google'ın "insanlar gerçekten bunu arıyor" listesi — tahmin değil, gerçek talep.` },
          { title: 'Öneri çiplerine tek tek tıkla', sub: `Her öneri kendi analizini açar. Not al: hangilerinde zorluk 55'in altında? Hangilerinde top 10'da 18 aydan genç app var? (Genç app varsa kapı açık demektir.)` },
          { title: 'Bulk Scan ile toplu karşılaştır', sub: `Aday kelimelerinin hepsini Bulk Scan'e yapıştır — fırsat skoruna göre sıralanmış tablo alırsın.` },
          { title: '1 ana + 4 long-tail seç ve yaz', sub: `Seçim kriteri: (a) zorluk <55, (b) autocomplete'te geçiyor, (c) uygulamanın gerçekten yaptığı işi anlatıyor. Alakasız popüler kelime seçme — indiren hemen siler, silinme oranı sıralamanı düşürür.` },
        ]} />

        <div className="card">
          <div className="card-title">Örnek Seçim (IPTV Senaryosu)</div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Rol</th><th>Kelime</th><th>Zorluk</th><th>Neden</th></tr></thead>
              <tbody>
                {[
                  ['Ana', 'iptv player', '~60', '2. ay hedefi, başlıkta taşınacak'],
                  ['LT-1', 'm3u player', '~45', `autocomplete'te var, direkt özellik`],
                  ['LT-2', 'iptv stream player', '~40', `autocomplete'ten geldi`],
                  ['LT-3', 'm3u iptv', '~42', 'iki özelliğin birleşimi'],
                  ['LT-4', 'iptv oynatıcı türkçe', '~30', 'yerel + az rekabet'],
                ].map((row) => (
                  <tr key={row[1]}>
                    <td><span className="tag">{row[0]}</span></td>
                    <td style={{ color: 'var(--text)' }}>{row[1]}</td>
                    <td style={{ fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--muted)' }}>{row[2]}</td>
                    <td style={{ fontSize: 12.5, color: 'var(--muted)' }}>{row[3]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <Tasks phase="faz1" />

        {/* ===== FAZ 2 ===== */}
        <SectionHead id="faz2" eyebrow="Faz 2 · Gün 2-4" title="Kelimeleri yerleştir — asıl iş burada" />
        <P>
          &quot;Long-tail kelimeleri nasıl kullanacağım?&quot; sorusunun cevabı: <strong>mağaza metnine, doğru alana, doğru dozda yazarak.</strong>{' '}
          Google ve Apple uygulamanı bu metinlerden tanır. Her alanın farklı ağırlığı var:
        </P>

        <div style={{ display: 'grid', gap: 0, border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden', margin: '14px 0' }}>
          {[
            {
              name: 'Başlık (Title)', limit: '30 karakter', role: 'En güçlü sinyal — ana kelimen burada olmak zorunda',
              example: <>TVGo: <mark style={{ background: 'var(--accent-dim)', color: 'var(--accent)', padding: '0 3px', borderRadius: 3 }}>IPTV Player</mark> — <mark style={{ background: 'var(--accent-dim)', color: 'var(--accent)', padding: '0 3px', borderRadius: 3 }}>M3U</mark> TV <span style={{ color: 'var(--muted)', fontFamily: 'var(--mono)', fontSize: 11 }}>(28 kr)</span></>,
              note: `Formül: Marka + ana kelime + 1 long-tail parçası. Keyword Decoder'da gördün: "iptv"de top 5'in 5'i de kelimeyi başlıkta taşıyor. Başlığın ilk kelimeleri en ağır basar.`,
            },
            {
              name: 'Kısa açıklama (Short description)', limit: '80 karakter', role: `İkinci en güçlü alan + kullanıcının ilk okuduğu cümle`,
              example: <><mark style={{ background: 'var(--accent-dim)', color: 'var(--accent)', padding: '0 3px', borderRadius: 3 }}>M3U</mark> ve Xtream listelerinizi oynatın — hızlı, reklamsız <mark style={{ background: 'var(--accent-dim)', color: 'var(--accent)', padding: '0 3px', borderRadius: 3 }}>iptv stream player</mark> <span style={{ color: 'var(--muted)', fontFamily: 'var(--mono)', fontSize: 11 }}>(79 kr)</span></>,
              note: 'Başlığa sığmayan 1-2 long-tail buraya. Ama cümle insan için akıcı olmalı — kelime dizisi değil.',
            },
            {
              name: 'Uzun açıklama (Full description)', limit: '4000 karakter', role: `Google Play'de indexlenir (iOS'ta indexlenmez) — tüm long-tail'ler burada`,
              example: <><strong>İlk paragraf:</strong> &quot;TVGo, <mark style={{ background: 'var(--accent-dim)', color: 'var(--accent)', padding: '0 3px', borderRadius: 3 }}>m3u player</mark> ve Xtream Codes destekli modern bir <mark style={{ background: 'var(--accent-dim)', color: 'var(--accent)', padding: '0 3px', borderRadius: 3 }}>iptv player</mark>&apos;dır…&quot;</>,
              note: `Devamında: her long-tail 2-4 kez, doğal cümleler içinde, madde işaretli özellik listesiyle. Kural: bir kelime en fazla 4-5 kez — üst üste tekrar (stuffing) cezalandırılır.`,
            },
            {
              name: 'iOS: Subtitle + Keywords alanı', limit: '30 + 100 karakter', role: `App Store'un gizli silahı — kullanıcı görmez, arama motoru görür`,
              example: <>Keywords: <mark style={{ background: 'var(--accent-dim)', color: 'var(--accent)', padding: '0 3px', borderRadius: 3 }}>m3u,iptv player,stream,xtream,canlı tv,oynatıcı,m3u8,tv izle</mark></>,
              note: `Virgülle ayır, boşluk bırakma (karakter israfı), başlıkta geçen kelimeyi tekrarlama (Apple zaten sayıyor).`,
            },
          ].map((f, i, arr) => (
            <div key={f.name} style={{ padding: '14px 16px', background: 'var(--surface)', borderBottom: i < arr.length - 1 ? '1px solid var(--border)' : 'none' }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
                <span style={{ fontWeight: 700, fontSize: 13.5, color: 'var(--text)' }}>{f.name}</span>
                <span style={{ fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--bg)', background: 'var(--accent)', padding: '1px 8px', borderRadius: 999 }}>{f.limit}</span>
                <span style={{ fontSize: 12, color: 'var(--muted)' }}>{f.role}</span>
              </div>
              <div style={{ fontSize: 13.5, background: 'var(--bg)', border: '1px dashed var(--border)', borderRadius: 8, padding: '9px 12px', color: 'var(--text)' }}>{f.example}</div>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 6, lineHeight: 1.6 }}>{f.note}</div>
            </div>
          ))}
        </div>

        <h3 style={{ fontSize: 15, color: 'var(--text)', margin: '20px 0 6px' }}>Google Play Console&apos;da adım adım nasıl değiştirilir</h3>
        <ConsolePath steps={['play.google.com/console', 'Uygulamanı seç', 'Büyüme (Grow)', 'Mağaza girişi', 'Ana mağaza girişi', 'Düzenle → Kaydet → İncelemeye gönder']} />
        <P>
          <span style={{ color: 'var(--muted)', fontSize: 12.5 }}>
            İnceleme genelde birkaç saat-2 gün sürer. Metadata değişikliği yeni sürüm (APK/AAB) gerektirmez. iOS&apos;ta keyword alanı yalnızca{' '}
            <strong>yeni sürümle birlikte</strong> güncellenir — App Store Connect → sürüm sayfası.
          </span>
        </P>

        <InfoCard label="Altın kural: tek seferde tek büyük değişiklik" color="var(--warn)">
          Başlığı, kısa açıklamayı ve uzun açıklamayı aynı gün değiştir, sonra <strong>7 gün hiçbir şeye dokunma.</strong>{' '}
          Sıralama değişimini Keyword Tracker&apos;dan izle. Her hafta bir şey değiştirirsen neyin işe yaradığını asla bilemezsin.
        </InfoCard>
        <Tasks phase="faz2" />

        {/* ===== FAZ 3 ===== */}
        <SectionHead id="faz3" eyebrow="Faz 3 · Gün 4-7" title="Mağaza sayfanı satışa hazırla" />
        <P>
          Kelimeler seni <em>buldurur</em>; görseller <em>indirtir</em>. Sayfana gelen 100 kişiden kaçının indirdiğine{' '}
          <strong>dönüşüm oranı (CVR)</strong> denir ve mağazalar bunu sıralamada kullanır: aynı gösterimde daha çok indirme alan yükselir.
        </P>

        <div style={{ display: 'flex', gap: 14, overflowX: 'auto', padding: '6px 2px 14px' }}>
          {[
            ['Tüm M3U listelerini tek yerden aç', '1. kare: en güçlü fayda, 5-7 kelimelik dev başlık + ekran'],
            ['Donmadan izle — hızlı yayın motoru', `2. kare: en çok şikayet edilen sorunun çözümü (Yorum Madencisi'nden bul)`],
            ['EPG + favoriler + çocuk kilidi', '3. kare: özellik seti — rakipte olmayanı öne koy'],
          ].map(([h, c]) => (
            <div key={h} style={{ flex: 'none', width: 158, border: '2px solid var(--border)', borderRadius: 18, background: 'var(--surface)', padding: '12px 10px', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontWeight: 800, fontSize: 12.5, lineHeight: 1.3, color: 'var(--text)' }}>{h}</div>
              <div style={{ borderRadius: 8, background: 'var(--accent-dim)', border: '1px solid var(--border)', height: 88, position: 'relative', overflow: 'hidden' }}>
                <div style={{ position: 'absolute', top: 10, left: 10, right: 10, height: 10, borderRadius: 4, background: 'var(--accent)', opacity: 0.7 }} />
                <div style={{ position: 'absolute', top: 30, left: 10, right: 10, bottom: 10, borderRadius: 6, background: 'var(--border)' }} />
              </div>
              <div style={{ fontSize: 10.5, color: 'var(--muted)', lineHeight: 1.35 }}>{c}</div>
            </div>
          ))}
        </div>

        <Bullets items={[
          <><strong>Her karede büyük yazı + gerçek ekran.</strong> Çıplak ekran görüntüsü koyma — insanlar küçük yazıyı okumaz.</>,
          <><strong>Rakip analizi hazır:</strong> Keyword Decoder&apos;daki top 5 app&apos;in sayfalarını aç, ekran görüntülerine bak. İyi yaptıklarını al, kötü yaptıklarını fırsata çevir.</>,
          <><strong>İkon testi:</strong> ikonunu 48 piksel boyutunda ve rakip ikonların yanında görüntüle. 1 saniyede anlaşılmıyorsa sadeleştir, karışıyorsa renk değiştir.</>,
          <><strong>Video (opsiyonel ama etkili):</strong> 15-30 saniye, ilk 5 saniyede uygulama ne yapıyor göster. Ekran kaydı + ücretsiz kurgu aracı yeter.</>,
        ]} />
        <Tasks phase="faz3" />

        {/* ===== FAZ 4 ===== */}
        <SectionHead id="faz4" eyebrow="Faz 4 · Sürekli çalışan motor" title="Puan & yorum motorunu kur" />
        <P>
          Keyword Decoder&apos;da gördün: &quot;iptv player&quot; top listesinin medyanı ~11K puanlama. Bu kütle kendiliğinden birikmez —
          uygulamanın içine <strong>doğru anda soran</strong> bir sistem kurulur:
        </P>
        <Steps items={[
          { title: `In-App Review API'yi ekle`, sub: `Google Play: "In-App Review API" (uygulamadan çıkmadan 5 yıldız penceresi açar). iOS: SKStoreReviewController. İkisi de birkaç satır kod.` },
          { title: 'Doğru anı seç: başarı ânından hemen sonra', sub: 'IPTV örneği: kullanıcı bir yayını 10+ dakika kesintisiz izledikten sonra. Yanlış an: ilk açılış, hata sonrası, bir işin ortası. Kızgın kullanıcıya puan sorulmaz.' },
          { title: 'Her yoruma 24-48 saat içinde cevap ver', sub: `Özellikle 1-2 yıldızlılara. Sorunu çözüp cevap yazarsan kullanıcı puanı yükseltebilir. Yorum Madencisi şikayetleri kategorize ediyor; en sık 3 şikayeti bir sonraki sürümde çöz.` },
        ]} />
        <Tasks phase="faz4" />

        {/* ===== FAZ 5 ===== */}
        <SectionHead id="faz5" eyebrow="Faz 5 · Gün 14+ (metadata oturduktan sonra)" title="Reklam: ne zaman, nasıl, kaç para" />
        <InfoCard label="Önce karar: reklam vermeli misin?" color="var(--accent)">
          <Bullets items={[
            <><strong>Vermelisin</strong>, eğer: kelimen tekelleşmişse (Keyword Decoder&apos;da &quot;top 3 indirme payı %70+&quot;), organik başlangıç çok yavaşsa ve bütçen varsa. Reklam çarkın ilk itişidir.</>,
            <><strong>Beklemelisin</strong>, eğer: Faz 2-3 bitmemişse. Kötü mağaza sayfasına reklam vermek delik kovaya su taşımaktır — tıklayan indirmez, paran gider.</>,
            <><strong>Hiç şart değil</strong>, eğer: long-tail&apos;lerde organik yükseliş zaten başladıysa. Reklam hızlandırıcıdır, zorunluluk değil.</>,
          ]} />
        </InfoCard>

        <h3 style={{ fontSize: 15, color: 'var(--text)', margin: '20px 0 6px' }}>Google Ads &quot;Uygulama Kampanyası&quot; — hiç vermemiş biri için</h3>
        <P>
          <span style={{ color: 'var(--muted)', fontSize: 12.5 }}>
            Google, uygulama reklamlarında kelime/yer seçtirmez: sen bütçe + metin verirsin, o Play Store araması, YouTube ve web&apos;de otomatik gösterir.
          </span>
        </P>
        <Steps items={[
          { title: 'Hesap aç: ads.google.com', sub: `Google hesabınla gir. "Akıllı kampanya" sihirbazını atla — "Uzman moduna geç" de. Ödeme için kart ekle (harcama günlük bütçeyle sınırlı, sürpriz yok).` },
          {
            title: `Yeni kampanya → hedef "Uygulama tanıtımı"`, sub: `Kampanya türü "Uygulama", platform Android (veya iOS), uygulamanı mağazadan ara ve seç.`,
            extra: (
              <div style={{ border: '1px solid var(--border)', borderRadius: 10, background: 'var(--bg)', padding: '10px 12px', marginTop: 8, fontSize: 13 }}>
                <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: 1, color: 'var(--muted)', marginBottom: 6 }}>ads.google.com → Yeni kampanya → Hedefin ne?</div>
                {['Satışlar', 'Potansiyel müşteriler'].map((o) => (
                  <div key={o} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '4px 2px', color: 'var(--muted)' }}>
                    <span style={{ width: 13, height: 13, borderRadius: '50%', border: '2px solid var(--muted)', flex: 'none' }} />{o}
                  </div>
                ))}
                <div style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '4px 2px', color: 'var(--text)' }}>
                  <span style={{ width: 13, height: 13, borderRadius: '50%', border: '2px solid var(--accent)', background: 'radial-gradient(circle at center, var(--accent) 0 45%, transparent 50%)', flex: 'none' }} />
                  <strong>Uygulama tanıtımı</strong> ← bunu seç
                </div>
              </div>
            ),
          },
          { title: `Alt tür: "Uygulama yüklemeleri" + hedefleme: "Yükleme hacmi"`, sub: `"Tüm kullanıcılar" ile başla. tCPI (yükleme başına hedef maliyet) alanını ilk kampanyada BOŞ BIRAK — Google önce öğrensin, 2 hafta sonra veriye göre ayarlarsın.` },
          { title: 'Konum + dil + bütçe', sub: `Sadece hedef ülkeni seç (örn. Türkiye). Günlük bütçe: test için $10-20/gün. Daha azıyla Google'ın öğrenme sistemi sağlıklı çalışmaz.` },
          { title: 'Reklam öğelerini gir', sub: `5 başlık (30 kr — long-tail'lerini burada da kullan: "M3U IPTV Player", "Donmadan Canlı TV"), 5 açıklama (90 kr), ekran görüntülerin ve varsa videon. Google en iyi kombinasyonu kendisi bulur.` },
          { title: 'Yayınla ve 2 hafta DOKUNMA', sub: `İlk 1-2 hafta "öğrenme dönemi": maliyet dalgalanır, panikleyip kapatma. 14 gün sonra CPI'a bak: utility app'lerde TR için ~$0.10-0.50, ABD için ~$1-4 normal (tahmini — nişe göre değişir).` },
          { title: '14. gün değerlendirmesi', sub: `Keyword Tracker'a bak: reklam dönerken long-tail sıraların yükseldi mi? Yükseldiyse çark çalışıyor — bütçeyi koru/artır. CPI çok yüksekse reklam öğelerini değiştir (özellikle ilk ekran görüntüsünü), bütçeyi değil.` },
        ]} />

        <InfoCard label="Bütçe matematiği — beklentini doğru kur" color="var(--blue)">
          <span style={{ fontFamily: 'var(--mono)' }}>$15/gün × 14 gün = $210</span> → CPI $0.30-0.80 varsayımıyla{' '}
          <span style={{ fontFamily: 'var(--mono)' }}>≈ 260-700 indirme</span>. Bu indirmeler tek başına amaç değil: amaç, 2 haftalık momentumun
          long-tail kelimelerdeki <em>organik</em> sıranı yukarı itmesi. Reklam kapandıktan sonra organik indirmeler eski seviyenin üstünde kalıyorsa yatırım dönüyor demektir.
        </InfoCard>

        <h3 style={{ fontSize: 15, color: 'var(--text)', margin: '20px 0 6px' }}>iOS tarafı: Apple Search Ads</h3>
        <Bullets items={[
          <><strong>Nerede:</strong> searchads.apple.com — App Store arama sonuçlarının en üstündeki reklam alanı. Niyeti en yüksek reklam türü: kullanıcı zaten o kelimeyi arıyor.</>,
          <><strong>Basic mi Advanced mı:</strong> Basic&apos;te sadece bütçe verirsin (kolay ama kontrolsüz). <strong>Advanced&apos;i seç:</strong> kelime bazında teklif verebilirsin — long-tail stratejinle birebir örtüşür.</>,
          <><strong>İlk kampanya:</strong> long-tail&apos;lerini <em>exact match</em> ekle (&quot;m3u player&quot;, &quot;iptv oynatıcı&quot;), tıklama başı teklif (CPT) $0.30-1.00, günlük $5-10 yeter. Head keyword&apos;e (&quot;iptv&quot;) teklif verme — pahalı ve dönüşümü düşük.</>,
        ]} />
        <Tasks phase="faz5" />

        {/* ===== FAZ 6 ===== */}
        <SectionHead id="faz6" eyebrow="Faz 6 · Sürekli" title="Reklamsız büyüme kanalları" />
        <P>Mağaza dışından gelen her indirme ve her bahsetme, mağaza içi sıralamanı da besler. IPTV nişinde en güçlü kanallar:</P>
        <Bullets items={[
          <><strong>YouTube inceleme videoları — bu nişin kralı.</strong> &quot;en iyi iptv player&quot; araması yapan binlerce kişi var. Bu videoları çeken 5-10 kanal bul, incelemeleri için ulaş (küçük kanallar çoğu zaman ücretsiz/düşük ücretle yapar). Tek iyi video aylarca indirme getirir.</>,
          <><strong>Topluluklar:</strong> Reddit, Telegram grupları, DonanımHaber gibi forumlar. Kural: reklam yapma, <em>faydalı ol</em> — sorulara cevap verirken uygulamanı doğal şekilde an. Spam yapan atılır.</>,
          <><strong>Basit bir web sayfası:</strong> tek sayfa + &quot;m3u listesi nasıl yüklenir&quot; gibi 3-5 yardım yazısı. Google web aramasından mağaza sayfana trafik akıtır. Ücretsiz: GitHub Pages veya Vercel.</>,
          <><strong>Sürüm temposu:</strong> 2-4 haftada bir güncelleme (Keyword Decoder&apos;da gördün: top listenin çoğu son 60 günde güncellenmiş). Sürüm notlarına da doğal biçimde kelimelerini yaz.</>,
        ]} />
        <Tasks phase="faz6" />

        {/* ===== FAZ 7 ===== */}
        <SectionHead id="faz7" eyebrow="Faz 7 · Her hafta 30 dakika" title="Ölç, düzelt, tekrarla" />
        <P>ASO tek atış değil, haftalık ritimdir. Salı sabahı 30 dakikanı buna ayır:</P>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Sıra</th><th>Ne yapıyorsun</th><th>Hangi araçla</th><th>Süre</th></tr></thead>
            <tbody>
              {[
                ['1', '5 kelimenin sıra değişimine bak', 'Keyword Tracker / Sıralama Trendi', '5 dk'],
                ['2', 'Yeni yorumlara cevap ver, şikayet temasını not et', 'Yorum Madencisi', '10 dk'],
                ['3', 'Rakiplerde değişiklik var mı? (başlık, görsel, fiyat)', 'Rakip Analizi / Keyword Decoder', '5 dk'],
                ['4', 'Reklam dönüyorsa: CPI + harcama kontrolü', 'Google Ads paneli', '5 dk'],
                ['5', 'Karar: bu hafta ne değişecek? (tek şey!)', 'Full ASO Audit (ayda 1)', '5 dk'],
              ].map((r) => (
                <tr key={r[0]}>
                  <td style={{ fontFamily: 'var(--mono)', color: 'var(--muted)' }}>{r[0]}</td>
                  <td style={{ color: 'var(--text)', fontSize: 13 }}>{r[1]}</td>
                  <td style={{ fontSize: 12.5, color: 'var(--muted)' }}>{r[2]}</td>
                  <td style={{ fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--muted)' }}>{r[3]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <InfoCard label="Karar kuralları — kafan karışınca buraya dön" color="var(--accent)">
          <Bullets items={[
            <>Bir long-tail&apos;de <strong>ilk 10&apos;a girdiysen</strong> → piramitte bir üst kelimeye ağırlık ver (metadata&apos;da öne çek).</>,
            <>2 hafta geçti, kelimede <strong>hiç kıpırdama yoksa</strong> → o kelimeyi daha kolay bir long-tail ile değiştir.</>,
            <>Görüntülenme artıyor ama <strong>indirme artmıyorsa</strong> → sorun kelimede değil, sayfada: Faz 3&apos;e dön (görseller/ikon).</>,
            <>İndirme var ama <strong>silinme yüksekse</strong> → yanlış kullanıcı geliyor: kelimelerinin alaka düzeyini gözden geçir.</>,
          ]} />
        </InfoCard>
        <Tasks phase="faz7" />

        {/* ===== TAKVIM ===== */}
        <SectionHead id="takvim" eyebrow="Ek A" title="30 günlük takvim — hepsi bir arada" />
        <div style={{ display: 'grid', gap: 10, margin: '14px 0' }}>
          {[
            ['HAFTA 1', 'Temel atma', `Gün 1-2: kelime seçimi (Faz 1) · Gün 2-4: metadata yaz ve gönder (Faz 2) · Gün 4-7: görseller (Faz 3). Hafta sonunda: her şey mağazada canlı, Keyword Tracker'da başlangıç sıraları kayıtlı.`],
            ['HAFTA 2', `Motor kurulumu — metadata'ya dokunma`, `In-App Review ekle (Faz 4) · yorumlara cevap ver · YouTube kanallarına ulaş, web sayfasını aç (Faz 6). Gün 14: ilk sıra kontrolü — long-tail'lerde kıpırdanma bekleniyor.`],
            ['HAFTA 3', 'İtiş', 'Reklam kararı ver, veriyorsan kampanyayı kur (Faz 5) · yeni sürüm çıkar (bug fix + en sık şikayet) · haftalık rutin (Faz 7) başlasın.'],
            ['HAFTA 4', 'İlk değerlendirme', `Full ASO Audit çalıştır · Keyword Decoder'ı aynı kelimelerle tekrarla, 30 gün öncesiyle karşılaştır · ilk 10'a giren long-tail varsa piramitte yüksel · reklamın 14 günü dolduysa CPI kararı.`],
          ].map(([tag, b, body]) => (
            <div key={tag} style={{ display: 'grid', gridTemplateColumns: '92px 1fr', gap: 12, alignItems: 'start' }}>
              <div style={{ fontFamily: 'var(--mono)', fontSize: 12, fontWeight: 700, background: 'var(--accent-dim)', color: 'var(--accent)', borderRadius: 8, padding: '8px 10px', textAlign: 'center' }}>{tag}</div>
              <div style={{ borderLeft: '2px solid var(--border)', paddingLeft: 14, fontSize: 13, color: 'var(--muted)', lineHeight: 1.65 }}>
                <b style={{ display: 'block', color: 'var(--text)', marginBottom: 2 }}>{b}</b>{body}
              </div>
            </div>
          ))}
        </div>
        <InfoCard label="Gerçekçi beklenti" color="var(--blue)">
          30 günde: long-tail&apos;lerde ilk 10-20 görünür sonuçtur. 90 günde: mid kelimede (&quot;iptv player&quot;) ilk 20 iyi bir sonuçtur.
          Head kelime (&quot;iptv&quot;) aylar süren bir maratondur — Keyword Decoder&apos;daki 10M+&apos;lık rakiplerin oraya yıllarda geldiğini unutma.
        </InfoCard>

        {/* ===== YAPMA ===== */}
        <SectionHead id="yapma" eyebrow="Ek B" title="Asla yapma listesi — hesabını yakar" />
        <InfoCard label="Kalıcı ban / uygulama kaldırma riski" color="var(--red)">
          <Bullets items={[
            <><strong>İndirme satın alma</strong> (&quot;bot install&quot;, &quot;keyword install&quot; satan siteler): Google botları tanır; uygulaman kaldırılır, geliştirici hesabın kapanabilir.</>,
            <><strong>Teşvikli / sahte yorum:</strong> &quot;5 yıldız verene premium&quot; dahil. İki mağazada da açıkça yasak.</>,
            <><strong>Başkasının markasını kullanmak:</strong> başlığa/keyword&apos;e &quot;Netflix&quot;, &quot;Smarters&quot; gibi marka adları yazmak telif şikayetiyle kaldırılma sebebi.</>,
            <><strong>Keyword stuffing:</strong> açıklamaya alt alta 30 kelime dizmek. Yükseltmez, cezalandırır.</>,
            <><strong>IPTV nişine özel:</strong> lisanssız yayın içeriği barındıran/telifli kanal listesi dağıtan uygulamalar iki mağazadan da kaldırılıyor. Uygulaman <em>oynatıcı</em> olmalı, içerik <em>kullanıcının kendi listesi</em> olmalı — mağaza açıklamanda da bunu net yaz.</>,
          ]} />
        </InfoCard>

        {/* ===== SOZLUK ===== */}
        <SectionHead id="sozluk" eyebrow="Ek C" title="Mini sözlük" />
        <div className="card">
          <div style={{ display: 'grid', gap: 8 }}>
            {GLOSSARY.map(([term, def]) => (
              <div key={term} style={{ display: 'grid', gridTemplateColumns: '120px 1fr', gap: 12, fontSize: 13 }}>
                <span style={{ fontWeight: 700, color: 'var(--text)' }}>{term}</span>
                <span style={{ color: 'var(--muted)', lineHeight: 1.6 }}>{def}</span>
              </div>
            ))}
          </div>
        </div>

        <div style={{ marginTop: 32, paddingTop: 16, borderTop: '1px solid var(--border)', fontSize: 12, color: 'var(--muted)', lineHeight: 1.7 }}>
          Bu plan Keyword Decoder · Bulk Scan · Metadata Optimizer · Keyword Tracker · Yorum Madencisi · Full ASO Audit
          modülleriyle birlikte çalışacak şekilde yazıldı. Görev işaretlerin bu tarayıcıda saklanır.
        </div>
      </div>
    </Layout>
  )
}
