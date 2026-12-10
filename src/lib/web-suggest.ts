import { cacheThrough, CACHE_TTL } from '@/lib/cache'
import { CACHE_PREFIX } from '@/lib/cache-keys'

async function fetchSuggestEndpoint(
  seed: string,
  country: string,
  lang: string,
  ds?: 'yt'
): Promise<string[]> {
  const cleanSeed = seed.trim()
  if (!cleanSeed) return []

  const channel = ds === 'yt' ? 'yt' : 'web'
  const key = `${CACHE_PREFIX}:suggest:${channel}:${country}:${lang}:${cleanSeed.toLowerCase()}`

  return cacheThrough(key, CACHE_TTL.SUGGEST, async () => {
    try {
      const params = new URLSearchParams({
        client: 'firefox',
        hl: lang,
        gl: country,
        q: cleanSeed,
      })
      if (ds) params.set('ds', ds)

      const res = await fetch(`https://suggestqueries.google.com/complete/search?${params.toString()}`, {
        signal: AbortSignal.timeout(4000),
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; ASOTool/1.0)',
        },
      })
      if (!res.ok) return []

      const data = (await res.json()) as unknown
      if (!Array.isArray(data) || !Array.isArray(data[1])) return []

      return data[1]
        .filter((item): item is string => typeof item === 'string')
        .map((s) => s.toLowerCase().trim())
        .filter(Boolean)
    } catch {
      return []
    }
  })
}

export async function fetchGoogleWebSuggest(
  seed: string,
  country = 'tr',
  lang = 'tr'
): Promise<string[]> {
  return fetchSuggestEndpoint(seed, country, lang)
}

export async function fetchYouTubeSuggest(
  seed: string,
  country = 'tr',
  lang = 'tr'
): Promise<string[]> {
  return fetchSuggestEndpoint(seed, country, lang, 'yt')
}
