// @ts-nocheck
'use client'

import { useState, useEffect } from 'react'
import Layout from '@/components/layout/Layout'
import type { KeywordSearchResponse } from '@/types/scraper'

export default function Keywords() {
  const [keyword, setKeyword] = useState('')
  const [appId, setAppId] = useState('')
  const [results, setResults] = useState<KeywordSearchResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [history, setHistory] = useState([])
  const [tracking, setTracking] = useState(false)
  const [trackedList, setTrackedList] = useState([])
  const [hunterOpen, setHunterOpen] = useState(false)
  const [hunterSeed, setHunterSeed] = useState('')
  const [hunterCountry, setHunterCountry] = useState('tr')
  const [hunterLoading, setHunterLoading] = useState(false)
  const [hunterData, setHunterData] = useState(null)
  const [hunterCopied, setHunterCopied] = useState(false)

  useEffect(() => {
    const saved = localStorage.getItem('myAppId') || ''
    setAppId(saved)
    const h = JSON.parse(localStorage.getItem('kwHistory') || '[]')
    setHistory(h)
    if (saved) loadTracked(saved)
  }, [])

  async function loadTracked(id) {
    try {
      const r = await fetch(`/api/tracked?appId=${encodeURIComponent(id)}`)
      const d = await r.json()
      if (!d.error) setTrackedList(d.tracked.map(t => t.keyword))
    } catch (e) { /* redis kurulu değilse sessizce geç */ }
  }

  async function toggleTrack() {
    if (!appId || !keyword) return
    setTracking(true)
    try {
      const isTracked = trackedList.includes(keyword)
      const r = await fetch('/api/tracked', {
        method: isTracked ? 'DELETE' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ appId, keyword })
      })
      const d = await r.json()
      if (d.error) { alert(d.error); return }
      setTrackedList(d.tracked.map(t => t.keyword))
    } finally { setTracking(false) }
  }

  async function search(overrideTerm?: string) {
    const target = (typeof overrideTerm === 'string' ? overrideTerm : keyword).trim()
    if (!target) return
    if (typeof overrideTerm === 'string') setKeyword(target)
    setLoading(true)
    setResults(null)
    try {
      const url = `/api/keywords?q=${encodeURIComponent(target)}&appId=${encodeURIComponent(appId)}&num=100`
      const r = await fetch(url)
      const d = await r.json()
      if (d.error) { alert(d.error); return }
      setResults(d)
      if (appId) loadTracked(appId)

      // Geçmişe kaydet
      const entry = { keyword: target, myRank: d.myRank, date: new Date().toISOString() }
      const newH = [entry, ...history.filter(h => h.keyword !== target)].slice(0, 20)
      setHistory(newH)
      localStorage.setItem('kwHistory', JSON.stringify(newH))
    } finally { setLoading(false) }
  }

  async function runHunter() {
    const s = (hunterSeed || keyword).trim()
    if (!s) return
    if (!hunterSeed.trim()) setHunterSeed(s)
    setHunterLoading(true)
    setHunterData(null)
    try {
      const langMap = { tr: 'tr', us: 'en', gb: 'en', de: 'de', fr: 'fr', es: 'es', br: 'pt' }
      const r = await fetch('/api/expand-keyword', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          seed: s,
          country: hunterCountry,
          lang: langMap[hunterCountry] || 'en',
        }),
      })
      const d = await r.json()
      if (d.error) { alert(d.error); return }
      setHunterData(d)
    } finally { setHunterLoading(false) }
  }

  async function copyAllHunterKeywords() {
    if (!hunterData?.suggestions?.length) return
    const text = hunterData.suggestions.map((s) => s.keyword).join(', ')
    await navigator.clipboard.writeText(text)
    setHunterCopied(true)
    setTimeout(() => setHunterCopied(false), 2000)
  }

  return (
    <Layout title="Keyword Tracker" badge="Sıralama Takibi">
      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-title">Keyword Ara</div>
        <div className="input-row">
          <input className="input" placeholder="Keyword girin (örn: not defteri)" value={keyword}
            onChange={e => setKeyword(e.target.value)} onKeyDown={e => e.key === 'Enter' && search()} />
          <input className="input" style={{ maxWidth: 280 }} placeholder="Package name (isteğe bağlı)" value={appId}
            onChange={e => setAppId(e.target.value)} />
          <button className="btn btn-primary" onClick={() => search()} disabled={loading || !keyword}>
            {loading ? <span className="spinner" /> : 'Ara'}
          </button>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <p style={{ fontSize: 11, color: 'var(--muted)', margin: 0 }}>Package name girerseniz kendi sıranız vurgulanır</p>
          <button
            type="button"
            className="btn btn-ghost"
            style={{ fontSize: 11, padding: '4px 10px' }}
            onClick={() => setHunterOpen((o) => !o)}
          >
            {hunterOpen ? '▾ Kelime Avcısını Gizle' : '🌐 Ücretsiz Kelime Avcısı (Play + Web + YouTube)'}
          </button>
        </div>
      </div>

      {hunterOpen && (
        <div className="card" style={{ marginBottom: 20, borderLeft: '3px solid var(--blue)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
            <div className="card-title" style={{ marginBottom: 0 }}>🌐 Ücretsiz Çoklu Kanal Kelime Avcısı</div>
            {hunterData?.suggestions?.length > 0 && (
              <button type="button" className="btn btn-ghost" style={{ fontSize: 11, padding: '4px 10px' }} onClick={copyAllHunterKeywords}>
                {hunterCopied ? '✓ Kopyalandı!' : `Tümünü Kopyala (${hunterData.suggestions.length})`}
              </button>
            )}
          </div>
          <div className="input-row" style={{ marginBottom: 10 }}>
            <input
              className="input"
              placeholder="Kök kelime (örn: iptv player, m3u)"
              value={hunterSeed}
              onChange={(e) => setHunterSeed(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && runHunter()}
            />
            <select className="input" style={{ maxWidth: 160 }} value={hunterCountry} onChange={(e) => setHunterCountry(e.target.value)}>
              <option value="tr">🇹🇷 TR</option>
              <option value="us">🇺🇸 US</option>
              <option value="gb">🇬🇧 UK</option>
              <option value="de">🇩🇪 DE</option>
              <option value="fr">🇫🇷 FR</option>
              <option value="es">🇪🇸 ES</option>
              <option value="br">🇧🇷 BR</option>
            </select>
            <button type="button" className="btn btn-primary" onClick={runHunter} disabled={hunterLoading || !(hunterSeed.trim() || keyword.trim())}>
              {hunterLoading ? <span className="spinner" /> : 'Kelime Çıkar'}
            </button>
          </div>
          <p style={{ fontSize: 11, color: 'var(--muted)', marginBottom: hunterData ? 14 : 0 }}>
            Ücretli API kullanmadan Google Play Autocomplete, Google Web Suggest, YouTube Suggest ve ilk 25 rakibin başlık kelimelerini çeker. Tıklanan kelimeyi doğrudan sıralamada arar.
          </p>

          {hunterData && (
            <div className="grid-2" style={{ gap: 14 }}>
              <div style={{ padding: 12, background: 'var(--bg)', borderRadius: 8 }}>
                <div style={{ fontSize: 11, color: 'var(--accent)', fontWeight: 600, marginBottom: 8 }}>
                  PLAY STORE AUTOCOMPLETE ({hunterData.autocomplete?.length || 0})
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {(hunterData.autocomplete || []).map((k) => (
                    <button key={k} type="button" className="tag" style={{ cursor: 'pointer', border: '1px solid var(--border)' }} onClick={() => search(k)}>
                      {k}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ padding: 12, background: 'var(--bg)', borderRadius: 8 }}>
                <div style={{ fontSize: 11, color: 'var(--blue)', fontWeight: 600, marginBottom: 8 }}>
                  GOOGLE WEB SUGGEST ({hunterData.googleSuggest?.length || 0})
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {(hunterData.googleSuggest || []).map((k) => (
                    <button key={k} type="button" className="tag" style={{ cursor: 'pointer', border: '1px solid var(--border)' }} onClick={() => search(k)}>
                      {k}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ padding: 12, background: 'var(--bg)', borderRadius: 8 }}>
                <div style={{ fontSize: 11, color: 'var(--red)', fontWeight: 600, marginBottom: 8 }}>
                  YOUTUBE SUGGEST ({hunterData.youtubeSuggest?.length || 0})
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {(hunterData.youtubeSuggest || []).map((k) => (
                    <button key={k} type="button" className="tag" style={{ cursor: 'pointer', border: '1px solid var(--border)' }} onClick={() => search(k)}>
                      {k}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ padding: 12, background: 'var(--bg)', borderRadius: 8 }}>
                <div style={{ fontSize: 11, color: 'var(--warn)', fontWeight: 600, marginBottom: 8 }}>
                  RAKİP BAŞLIK KELİMELERİ ({hunterData.competitorWords?.length || 0})
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {(hunterData.competitorWords || []).map((w) => (
                    <button
                      key={w.suggestedKeyword}
                      type="button"
                      className="tag"
                      style={{ cursor: 'pointer', border: '1px solid var(--border)' }}
                      onClick={() => search(w.suggestedKeyword)}
                    >
                      {w.suggestedKeyword} ({w.appearsIn})
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Geçmiş */}
      {history.length > 0 && !results && (
        <div className="card" style={{ marginBottom: 20 }}>
          <div className="card-title">Arama Geçmişi</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {history.map((h, i) => (
              <div key={i} style={{ cursor: 'pointer', padding: '6px 12px', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12 }}
                onClick={() => { setKeyword(h.keyword); }}>
                <span style={{ color: 'var(--text)' }}>{h.keyword}</span>
                {h.myRank && <span style={{ color: 'var(--accent)', marginLeft: 8, fontFamily: 'var(--mono)' }}>#{h.myRank}</span>}
                {!h.myRank && <span style={{ color: 'var(--muted)', marginLeft: 8 }}>—</span>}
              </div>
            ))}
          </div>
        </div>
      )}

      {loading && <div className="loading-row"><span className="spinner" /> Arama sonuçları çekiliyor (Play Store'dan gerçek veri)...</div>}

      {results && (
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
            <div className="card-title" style={{ marginBottom: 0 }}>"{results.keyword}" — {results.total} sonuç</div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              {results.myRank
                ? <span className={`rank ${results.myRank === 1 ? 'rank-1' : results.myRank <= 10 ? 'rank-top10' : 'rank-top50'}`}>
                    Senin sıran: #{results.myRank}
                  </span>
                : appId && <span className="rank rank-none">İlk {results.total}'de yok</span>
              }
              {appId && (
                <button className="btn btn-ghost" style={{ fontSize: 11, padding: '5px 10px' }}
                  onClick={toggleTrack} disabled={tracking}>
                  {tracking ? <span className="spinner" /> : trackedList.includes(results.keyword) ? '✓ Takipte' : '+ Günlük Takip Et'}
                </button>
              )}
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Uygulama</th>
                  <th>Geliştirici</th>
                  <th>Puan</th>
                  <th>İndirme</th>
                  <th>Ücret</th>
                </tr>
              </thead>
              <tbody>
                {results.results.map(a => (
                  <tr key={a.appId} style={a.isMe ? { background: 'var(--accent-dim)' } : {}}>
                    <td>
                      <span className={`rank ${a.rank === 1 ? 'rank-1' : a.rank <= 10 ? 'rank-top10' : a.rank <= 50 ? 'rank-top50' : ''}`}>
                        {a.rank}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        {a.icon && <img src={a.icon} style={{ width: 28, height: 28, borderRadius: 6 }} />}
                        <div>
                          <div style={{ color: a.isMe ? 'var(--accent)' : 'var(--text)', fontSize: 13, fontWeight: a.isMe ? 600 : 400 }}>
                            {a.title} {a.isMe && '← SEN'}
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--muted)', fontFamily: 'var(--mono)' }}>{a.appId}</div>
                        </div>
                      </div>
                    </td>
                    <td style={{ color: 'var(--muted)', fontSize: 12 }}>{a.developer}</td>
                    <td>
                      <span style={{ color: 'var(--warn)', fontSize: 13 }}>★ {a.score?.toFixed(1) ?? '—'}</span>
                    </td>
                    <td style={{ fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--muted)' }}>{a.installs ?? '—'}</td>
                    <td><span className="tag">{a.free ? 'Ücretsiz' : 'Ücretli'}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Layout>
  )
}
