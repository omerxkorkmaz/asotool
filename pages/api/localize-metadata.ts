import type { NextApiRequest, NextApiResponse } from 'next'
import { withApiHandler, sendJson } from '@/lib/api-handler'
import { geminiJson, getGeminiClient, stripMarkdown } from '@/lib/gemini'
import { ValidationError } from '@/lib/errors'

const DEFAULT_LOCALES = [
  { code: 'en-US', name: 'English (US)' },
  { code: 'tr-TR', name: 'Türkçe (TR)' },
  { code: 'de-DE', name: 'Deutsch (DE)' },
  { code: 'fr-FR', name: 'Français (FR)' },
  { code: 'es-ES', name: 'Español (ES)' },
  { code: 'pt-BR', name: 'Português (BR)' },
  { code: 'ar', name: 'العربية (AR)' },
  { code: 'nl-NL', name: 'Nederlands (NL)' },
  { code: 'it-IT', name: 'Italiano (IT)' },
  { code: 'pl-PL', name: 'Polski (PL)' },
] as const

const LIMITS = { title: 30, short: 80, full: 4000 } as const

function clampText(text: string, max: number): string {
  const clean = (stripMarkdown(text) ?? text ?? '').trim()
  if (clean.length <= max) return clean
  return clean.slice(0, max - 1).trim() + '…'
}

export interface LocalizedLocaleEntry {
  locale: string
  languageName: string
  title: string
  shortDescription: string
  fullDescription: string
  charCounts: {
    title: number
    short: number
    full: number
  }
}

async function localizeBatch(
  source: { title: string; shortDescription: string; fullDescription: string },
  batch: ReadonlyArray<{ code: string; name: string }>,
  isMediaPlayer: boolean
): Promise<LocalizedLocaleEntry[]> {
  const prompt = `Sen Google Play Store ASO lokalizasyon uzmanısın.
Aşağıdaki kaynak mağaza metnini verilen dillere DOĞAL, yüksek dönüşümlü ve Play Store arama kelimelerine uyumlu şekilde yerelleştir (kelimesi kelimesine robot çeviri yapma, o ülkenin kullanıcılarının Play Store'da aradığı terimleri kullan).

ZORUNLU KURALLAR:
1. "title" EN FAZLA 30 karakter olmalı (boşluklar dahil).
2. "shortDescription" EN FAZLA 80 karakter olmalı (boşluklar dahil).
3. "fullDescription" EN FAZLA 4000 karakter olmalı, okunabilir madde işaretleri içermeli.
4. Telif/politika ihlali kelimeleri ASLA kullanma ("free tv", "free channels", "watch movies free", "live sports free", "netflix", "bein", "bedava kanal", "şifresiz").
${isMediaPlayer ? '5. Medya oynatıcı olduğu için her dilde mutlaka "bu uygulama herhangi bir kanal/içerik sağlamaz, kullanıcı kendi yasal M3U/Xtream listesini ekler" yasal uyarısını (disclaimer) koru.' : ''}

KAYNAK METİN:
- Başlık: ${source.title}
- Kısa Açıklama: ${source.shortDescription}
- Uzun Açıklama:
${source.fullDescription.slice(0, 3500)}

HEDEF DİLLER:
${batch.map((b) => `- ${b.code} (${b.name})`).join('\n')}

Sadece geçerli JSON döndür:
{
  "translations": [
    {
      "locale": "de-DE",
      "title": "...",
      "shortDescription": "...",
      "fullDescription": "..."
    }
  ]
}`

  const ai = await geminiJson<{
    translations?: Array<{
      locale: string
      title: string
      shortDescription: string
      fullDescription: string
    }>
  }>(prompt)

  const list = ai?.translations || []
  return batch.map((target) => {
    const hit = list.find(
      (t) => t.locale?.toLowerCase() === target.code.toLowerCase()
    )
    const title = clampText(hit?.title || source.title, LIMITS.title)
    const shortDescription = clampText(
      hit?.shortDescription || source.shortDescription,
      LIMITS.short
    )
    const fullDescription = clampText(
      hit?.fullDescription || source.fullDescription,
      LIMITS.full
    )
    return {
      locale: target.code,
      languageName: target.name,
      title,
      shortDescription,
      fullDescription,
      charCounts: {
        title: title.length,
        short: shortDescription.length,
        full: fullDescription.length,
      },
    }
  })
}

async function handler(req: NextApiRequest, res: NextApiResponse) {
  const {
    title,
    shortDescription,
    fullDescription,
    locales,
    isMediaPlayer = true,
  } = req.body as {
    title?: string
    shortDescription?: string
    fullDescription?: string
    locales?: string[]
    isMediaPlayer?: boolean
  }

  if (!title?.trim() || !shortDescription?.trim() || !fullDescription?.trim()) {
    throw new ValidationError('title, shortDescription ve fullDescription zorunlu')
  }

  if (!getGeminiClient()) {
    throw new ValidationError('Toplu lokalizasyon için GEMINI_API_KEY tanımlı olmalıdır.')
  }

  const targetLocales =
    Array.isArray(locales) && locales.length > 0
      ? DEFAULT_LOCALES.filter((l) => locales.includes(l.code)).slice(0, 10)
      : [...DEFAULT_LOCALES]

  const finalTargets = targetLocales.length ? targetLocales : [...DEFAULT_LOCALES]

  const batches: Array<ReadonlyArray<{ code: string; name: string }>> = []
  for (let i = 0; i < finalTargets.length; i += 5) {
    batches.push(finalTargets.slice(i, i + 5))
  }

  const batchResults = await Promise.all(
    batches.map((b) =>
      localizeBatch(
        {
          title: title.trim(),
          shortDescription: shortDescription.trim(),
          fullDescription: fullDescription.trim(),
        },
        b,
        Boolean(isMediaPlayer)
      )
    )
  )

  const translations = batchResults.flat()

  sendJson(res, {
    count: translations.length,
    generatedAt: new Date().toISOString(),
    translations,
  })
}

export default withApiHandler(handler, { methods: ['POST'], routeName: 'localize-metadata' })
