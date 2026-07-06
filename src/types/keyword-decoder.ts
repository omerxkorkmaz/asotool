/** Keyword Decoder — "bu keyword'de bu app neden 1 numara?" analiz tipleri */

export type TitleMatchType = 'exact' | 'partial' | 'none'

export interface DecodedApp {
  rank: number
  appId: string
  title: string
  developer: string
  icon?: string
  score?: number
  ratings?: number
  installs?: string
  minInstalls?: number
  genre?: string
  free: boolean
  offersIAP?: boolean
  adSupported?: boolean
  releasedAt?: string
  ageDays: number | null
  updatedDaysAgo: number | null
  /** Yaşa bölünmüş minimum indirme — günlük organik hız tahmini */
  installsPerDay: number | null
  titleMatch: TitleMatchType
  /** Keyword'ün başlıktaki kelime pozisyonu (1 = ilk kelime) */
  titlePosition: number | null
  summaryMatch: boolean
  /** Uzun açıklamada keyword kaç kez geçiyor */
  descriptionMentions: number
  firstParagraphMatch: boolean
  hasVideo: boolean
  screenshotCount: number
  /** 0-100 — bu app'in keyword üzerindeki hakimiyet skoru */
  dominanceScore: number
  /** Neden bu sırada — gerçek veriden türetilen açıklamalar */
  rankDrivers: string[]
}

export interface KeywordMarket {
  totalResults: number
  analyzedTopCount: number
  exactTitleMatchesTop: number
  partialTitleMatchesTop: number
  avgMinInstallsTop: number
  medianRatingsTop: number
  avgScoreTop: number
  /** Top 3'ün, analiz edilen tüm appler içindeki indirme payı (%) */
  installConcentrationTop3: number
  /** 18 aydan genç app sayısı (pazar hâlâ girilebilir sinyali) */
  newcomersTop: number
  /** Son 60 günde güncellenen app sayısı */
  recentlyUpdatedTop: number
  difficulty: number
  difficultyLabel: string
  opportunity: number
  opportunityLabel: string
}

export interface MyAppComparison {
  appId: string
  title: string
  icon?: string
  myRank: number | null
  dominanceScore: number
  titleMatch: TitleMatchType
  summaryMatch: boolean
  descriptionMentions: number
  minInstalls?: number
  ratings?: number
  /** Top 10 ile aramdaki somut farklar */
  gaps: string[]
}

export interface IosTopApp {
  rank: number
  appId: string
  title: string
  developer: string
  icon?: string
  score?: number
  titleMatch: TitleMatchType
}

export interface KeywordDecoderAiInsights {
  /** Zirvenin hikayesi — bu appler bu indirmeleri nasıl aldı */
  successStory: string
  appExplanations: Array<{ appId: string; why: string }>
  entryStrategy: string[]
  longTailIdeas: string[]
}

export interface KeywordDecoderResult {
  success: true
  keyword: string
  country: string
  lang: string
  analyzedAt: string
  fromCache?: boolean
  aiAvailable: boolean
  fallbackMode: boolean
  market: KeywordMarket
  apps: DecodedApp[]
  /** Top applerin ortak paydaları — kazanma formülü */
  successFormula: string[]
  demandSignals: { suggestions: string[]; interpretation: string }
  /** Bu keyword'e giriş planı — sıralı aksiyonlar */
  entryPlan: string[]
  myApp: MyAppComparison | null
  /** myAppId verildi ama app çekilemediyse kullanıcıya gösterilecek not */
  myAppNotice?: string
  iosTop: IosTopApp[]
  dataSources: string[]
  aiInsights: KeywordDecoderAiInsights | null
}
