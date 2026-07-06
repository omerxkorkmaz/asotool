'use client'

import { useEffect, useState } from 'react'
import Layout from '@/components/layout/Layout'
import { COUNTRY_PRESETS, fmtNum } from '@/lib/languages'
import type { DecodedApp, KeywordDecoderResult } from '@/types/keyword-decoder'

const MATCH_LABEL: Record<string, { text: string; color: string }> = {
  exact: { text: 'Birebir', color: 'var(--accent)' },
  partial: { text: 'Kısmi', color: 'var(--warn)' },
  none: { text: 'Yok', color: 'var(--red)' },
}

function scoreColor(v: number): string {
  if (v >= 70) return 'var(--red)'
  if (v >= 45) return 'var(--warn)'
  return 'var(--accent)'
}

function oppColor(v: number): string {
  if (v >= 70) return 'var(--accent)'
  if (v >= 45) return 'var(--warn)'
  return 'var(--red)'
}

function StatChip({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 8, padding: '8px 12px', minWidth: 110 }}>
      <div style={{ fontSize: 10, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: 0.5 }}>{label}</div>
      <div style={{ fontSize: 15, color: 'var(--text)', fontFamily: 'var(--mono)', marginTop: 2 }}>{value}</div>
    </div>
  )
}

export default function KeywordDecoder() {
  const [keyword, setKeyword] = useState('')
  const [country, setCountry] = useState('tr')
  const [myAppId, setMyAppId] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<KeywordDecoderResult | null>(null)
  const [expanded, setExpanded] = useState<string | null>(null)

  useEffect(() => {
    setMyAppId(localStorage.getItem('kwdecoder:myAppId') || '')
  }, [])

  async function analyze() {
    const kw = keyword.trim()
    if (!kw || loading) return
    setLoading(true)
    setError(null)
    setResult(null)
    setExpanded(null)
    localStorage.setItem('kwdecoder:myAppId', myAppId.trim())
    try {
      const preset = COUNTRY_PRESETS.find((c) => c.gl === country)
      const r = await fetch('/api/keyword-decoder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          keyword: kw,
          country,
          lang: preset?.hl || 'tr',
          myAppId: myAppId.trim() || undefined,
        }),
      })
      const data = await r.json()
      if (!r.ok || data.error) {
        setError(data.error || `İstek başarısız (${r.status})`)
        return
      }
      setResult(data)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Beklenmeyen hata')
    } finally {
      setLoading(false)
    }
  }

  const aiWhy = (appId: string): string | null =>
    result?.aiInsights?.appExplanations.find((e) => e.appId === appId)?.why ?? null

  return (
    <Layout title="Keyword Decoder" badge="Zirve Analizi">
      {/* Giriş */}
      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-title">Keyword Çöz</div>
        <p style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 12, lineHeight: 1.6 }}>
          Bir keyword gir (örn: <strong>iptv</strong>) — zirvedeki uygulamaların bu kelimede <em>neden</em> çıktığını,
          indirmelerini nasıl aldıklarını ve senin nasıl gireceğini gerçek Play Store verisiyle çözer.
        </p>
        <div className="input-row" style={{ flexWrap: 'wrap', gap: 8 }}>
          <input
            className="input"
            style={{ flex: 2, minWidth: 180 }}
            placeholder='Keyword (örn: iptv)'
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && analyze()}
          />
          <select className="input" style={{ flex: 1, minWidth: 130 }} value={country} onChange={(e) => setCountry(e.target.value)}>
            {COUNTRY_PRESETS.map((c) => (
              <option key={c.gl} value={c.gl}>{c.flag} {c.label}</option>
            ))}
          </select>
          <input
            className="input"
            style={{ flex: 2, minWidth: 200 }}
            placeholder="Kendi package name'in (opsiyonel)"
            value={myAppId}
            onChange={(e) => setMyAppId(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && analyze()}
          />
          <button className="btn btn-primary" onClick={analyze} disabled={loading || !keyword.trim()}>
            {loading ? <span className="spinner" /> : '⌕ Çöz'}
          </button>
        </div>
      </div>

      {loading && (
        <div className="empty">
          <div className="icon">⌛</div>
          <div>Top 100 taranıyor, ilk 8 app&apos;in tam verisi çekiliyor, sinyaller çözülüyor…</div>
          <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 6 }}>~15-40 saniye sürebilir</div>
        </div>
      )}

      {error && (
        <div className="card" style={{ borderColor: 'var(--red)', marginBottom: 20 }}>
          <div style={{ color: 'var(--red)', fontSize: 13 }}>⚠ {error}</div>
        </div>
      )}

      {!loading && !result && !error && (
        <div className="empty">
          <div className="icon">◉</div>
          <div>&quot;Bu app bu kelimede nasıl 10M indirme aldı?&quot; sorusunun cevabı burada</div>
        </div>
      )}

      {result && (
        <div className="stack">
          {/* Pazar özeti */}
          <div className="card">
            <div className="card-title">
              &quot;{result.keyword}&quot; Pazarı — {COUNTRY_PRESETS.find((c) => c.gl === result.country)?.label ?? result.country}
              {result.fromCache && <span className="tag" style={{ marginLeft: 8 }}>cache</span>}
            </div>
            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14 }}>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 30, fontFamily: 'var(--mono)', color: scoreColor(result.market.difficulty) }}>
                  {result.market.difficulty}
                </div>
                <div style={{ fontSize: 11, color: 'var(--muted)' }}>Zorluk — {result.market.difficultyLabel}</div>
              </div>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 30, fontFamily: 'var(--mono)', color: oppColor(result.market.opportunity) }}>
                  {result.market.opportunity}
                </div>
                <div style={{ fontSize: 11, color: 'var(--muted)' }}>Fırsat — {result.market.opportunityLabel}</div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', flex: 1 }}>
                <StatChip label="Sonuç" value={String(result.market.totalResults)} />
                <StatChip label={`Başlıkta birebir (top ${result.market.analyzedTopCount})`} value={`${result.market.exactTitleMatchesTop}/${result.market.analyzedTopCount}`} />
                <StatChip label="Ort. indirme" value={fmtNum(result.market.avgMinInstallsTop)} />
                <StatChip label="Medyan puanlama" value={fmtNum(result.market.medianRatingsTop)} />
                <StatChip label="Top 3 indirme payı" value={`%${result.market.installConcentrationTop3}`} />
                <StatChip label="18 aydan genç" value={String(result.market.newcomersTop)} />
              </div>
            </div>
            {result.aiInsights?.successStory && (
              <div style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 8, padding: 14 }}>
                <div style={{ fontSize: 11, color: 'var(--accent)', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                  ◎ Zirvenin Hikayesi (AI)
                </div>
                <p style={{ fontSize: 13, color: 'var(--text)', lineHeight: 1.8 }}>{result.aiInsights.successStory}</p>
              </div>
            )}
          </div>

          {/* Kazanma formülü */}
          {result.successFormula.length > 0 && (
            <div className="card">
              <div className="card-title">Kazanma Formülü — Zirvedekilerin Ortak Paydası</div>
              <ul style={{ paddingLeft: 18, display: 'grid', gap: 8 }}>
                {result.successFormula.map((f, i) => (
                  <li key={i} style={{ fontSize: 13, color: 'var(--text)', lineHeight: 1.7 }}>{f}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Top appler */}
          <div className="card">
            <div className="card-title">Top {result.apps.length} — Neden Oradalar? (satıra tıkla)</div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Uygulama</th>
                    <th>Başlık Eşleşme</th>
                    <th>İndirme</th>
                    <th>Günlük Hız</th>
                    <th>Puanlama</th>
                    <th>Hakimiyet</th>
                  </tr>
                </thead>
                <tbody>
                  {result.apps.map((a: DecodedApp) => (
                    <>
                      <tr
                        key={a.appId}
                        style={{ cursor: 'pointer' }}
                        onClick={() => setExpanded(expanded === a.appId ? null : a.appId)}
                      >
                        <td style={{ fontFamily: 'var(--mono)', color: 'var(--muted)' }}>{a.rank}</td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            {a.icon && <img src={a.icon} alt="" style={{ width: 28, height: 28, borderRadius: 6 }} />}
                            <div>
                              <div style={{ color: 'var(--text)', fontSize: 13 }}>{a.title}</div>
                              <div style={{ fontSize: 11, color: 'var(--muted)', fontFamily: 'var(--mono)' }}>{a.developer}</div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span style={{ color: MATCH_LABEL[a.titleMatch].color, fontSize: 12 }}>
                            {MATCH_LABEL[a.titleMatch].text}
                            {a.titlePosition === 1 ? ' · 1. kelime' : ''}
                          </span>
                        </td>
                        <td style={{ fontFamily: 'var(--mono)', fontSize: 12 }}>{fmtNum(a.minInstalls)}</td>
                        <td style={{ fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--muted)' }}>
                          {a.installsPerDay ? `~${fmtNum(a.installsPerDay)}/gün` : '—'}
                        </td>
                        <td style={{ fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--muted)' }}>
                          {fmtNum(a.ratings)} {a.score ? `★${a.score.toFixed(1)}` : ''}
                        </td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <div style={{ width: 52, height: 6, background: 'var(--border)', borderRadius: 3, overflow: 'hidden' }}>
                              <div style={{ width: `${a.dominanceScore}%`, height: '100%', background: 'var(--accent)' }} />
                            </div>
                            <span style={{ fontSize: 11, fontFamily: 'var(--mono)', color: 'var(--muted)' }}>{a.dominanceScore}</span>
                          </div>
                        </td>
                      </tr>
                      {expanded === a.appId && (
                        <tr key={`${a.appId}-detail`}>
                          <td colSpan={7} style={{ background: 'var(--bg)' }}>
                            <div style={{ padding: '10px 6px' }}>
                              <div style={{ fontSize: 11, color: 'var(--accent)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                                Sıralama Sürücüleri
                              </div>
                              <ul style={{ paddingLeft: 18, display: 'grid', gap: 6 }}>
                                {a.rankDrivers.map((dr, i) => (
                                  <li key={i} style={{ fontSize: 12.5, color: 'var(--text)', lineHeight: 1.6 }}>{dr}</li>
                                ))}
                              </ul>
                              {aiWhy(a.appId) && (
                                <p style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 10, lineHeight: 1.7 }}>
                                  <strong style={{ color: 'var(--accent)' }}>AI:</strong> {aiWhy(a.appId)}
                                </p>
                              )}
                              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
                                {a.genre && <span className="tag">{a.genre}</span>}
                                <span className="tag">{a.free ? 'Ücretsiz' : 'Ücretli'}</span>
                                {a.offersIAP && <span className="tag">IAP var</span>}
                                {a.adSupported && <span className="tag">Reklamlı</span>}
                                {a.hasVideo && <span className="tag">Video var</span>}
                                <span className="tag">{a.screenshotCount} ekran görüntüsü</span>
                                {a.releasedAt && <span className="tag">Yayın: {a.releasedAt}</span>}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Benim app'im */}
          {result.myAppNotice && (
            <div className="card" style={{ borderColor: 'var(--warn)' }}>
              <div style={{ color: 'var(--warn)', fontSize: 13 }}>⚠ {result.myAppNotice}</div>
            </div>
          )}
          {result.myApp && (
            <div className="card" style={{ borderColor: result.myApp.myRank && result.myApp.myRank <= 10 ? 'var(--accent)' : 'var(--warn)' }}>
              <div className="card-title">
                Senin Durumun — {result.myApp.title}
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
                <StatChip label="Sıran" value={result.myApp.myRank ? `#${result.myApp.myRank}` : 'İlk 100 dışı'} />
                <StatChip label="Hakimiyet skorun" value={String(result.myApp.dominanceScore)} />
                <StatChip label="Başlık eşleşme" value={MATCH_LABEL[result.myApp.titleMatch].text} />
                <StatChip label="İndirmen" value={fmtNum(result.myApp.minInstalls)} />
                <StatChip label="Puanlaman" value={fmtNum(result.myApp.ratings)} />
              </div>
              <div style={{ fontSize: 11, color: 'var(--warn)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                Top Liste ile Aranı Açan Farklar
              </div>
              <ul style={{ paddingLeft: 18, display: 'grid', gap: 6 }}>
                {result.myApp.gaps.map((g, i) => (
                  <li key={i} style={{ fontSize: 13, color: 'var(--text)', lineHeight: 1.7 }}>{g}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid-2">
            {/* Talep sinyalleri */}
            <div className="card">
              <div className="card-title">Talep Sinyalleri (Play Autocomplete)</div>
              <p style={{ fontSize: 12.5, color: 'var(--muted)', lineHeight: 1.7, marginBottom: 10 }}>
                {result.demandSignals.interpretation}
              </p>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {result.demandSignals.suggestions.map((s) => (
                  <span
                    key={s}
                    className="tag"
                    style={{ cursor: 'pointer' }}
                    title="Bu keyword'ü çöz"
                    onClick={() => { setKeyword(s); }}
                  >
                    {s}
                  </span>
                ))}
                {result.demandSignals.suggestions.length === 0 && (
                  <span style={{ fontSize: 12, color: 'var(--muted)' }}>Öneri yok</span>
                )}
              </div>
              {(result.aiInsights?.longTailIdeas?.length ?? 0) > 0 && (
                <>
                  <div style={{ fontSize: 11, color: 'var(--accent)', margin: '14px 0 8px', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                    Long-tail Fikirleri (AI)
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {result.aiInsights!.longTailIdeas.map((s) => (
                      <span key={s} className="tag" style={{ cursor: 'pointer' }} onClick={() => setKeyword(s)}>{s}</span>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* iOS */}
            <div className="card">
              <div className="card-title"> App Store (iOS) Top 10</div>
              {result.iosTop.length === 0 ? (
                <p style={{ fontSize: 12.5, color: 'var(--muted)' }}>iOS verisi alınamadı veya sonuç yok.</p>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr><th>#</th><th>Uygulama</th><th>Başlık</th><th>Puan</th></tr>
                    </thead>
                    <tbody>
                      {result.iosTop.map((a) => (
                        <tr key={a.appId}>
                          <td style={{ fontFamily: 'var(--mono)', color: 'var(--muted)' }}>{a.rank}</td>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              {a.icon && <img src={a.icon} alt="" style={{ width: 24, height: 24, borderRadius: 5 }} />}
                              <div>
                                <div style={{ color: 'var(--text)', fontSize: 12.5 }}>{a.title}</div>
                                <div style={{ fontSize: 10.5, color: 'var(--muted)' }}>{a.developer}</div>
                              </div>
                            </div>
                          </td>
                          <td>
                            <span style={{ color: MATCH_LABEL[a.titleMatch].color, fontSize: 12 }}>{MATCH_LABEL[a.titleMatch].text}</span>
                          </td>
                          <td style={{ fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--warn)' }}>
                            {a.score ? `★${a.score.toFixed(1)}` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Giriş planı */}
          <div className="card">
            <div className="card-title">Bu Keyword&apos;e Giriş Planın</div>
            <ol style={{ paddingLeft: 20, display: 'grid', gap: 8 }}>
              {(result.aiInsights?.entryStrategy?.length ? result.aiInsights.entryStrategy : result.entryPlan).map((p, i) => (
                <li key={i} style={{ fontSize: 13, color: 'var(--text)', lineHeight: 1.7 }}>{p}</li>
              ))}
            </ol>
            {result.aiInsights?.entryStrategy?.length ? (
              <details style={{ marginTop: 12 }}>
                <summary style={{ fontSize: 12, color: 'var(--muted)', cursor: 'pointer' }}>Heuristik plan (AI olmadan)</summary>
                <ol style={{ paddingLeft: 20, display: 'grid', gap: 6, marginTop: 8 }}>
                  {result.entryPlan.map((p, i) => (
                    <li key={i} style={{ fontSize: 12.5, color: 'var(--muted)', lineHeight: 1.6 }}>{p}</li>
                  ))}
                </ol>
              </details>
            ) : null}
            <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 12 }}>
              Kaynaklar: {result.dataSources.join(' · ')} — {new Date(result.analyzedAt).toLocaleString('tr-TR')}
              {!result.aiAvailable && ' · AI kapalı (GEMINI_API_KEY ekleyin) — heuristik mod'}
            </div>
          </div>
        </div>
      )}
    </Layout>
  )
}
