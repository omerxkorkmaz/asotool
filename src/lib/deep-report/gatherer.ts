import { getSupabase } from '@/lib/db/supabase'
import { getStoreAdapter, type Platform } from '@/lib/store-adapters'
import { scanExternalSignals } from '@/lib/external-signals'
import type { AppSnapshot, CompetitorReportRequest } from './types'

interface DailyMetricRow {
  rating?: number | null
  review_count?: number | null
  installs_min?: number | null
  installs_max?: number | null
}

interface KeywordRankRow {
  rank?: number | null
}

async function gatherAppSnapshot(
  appId: string,
  platform: Platform,
  targetKeywords: string[]
): Promise<AppSnapshot> {
  const adapter = getStoreAdapter(platform)

  const appInfo = await adapter.getApp(appId)

  const sb = getSupabase()
  let history: DailyMetricRow[] = []

  if (sb) {
    const thirtyDaysAgo = new Date()
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)
    const dateStr = thirtyDaysAgo.toISOString().split('T')[0]

    const { data: metricsHistory } = await sb
      .from('apps_daily_metrics')
      .select('*')
      .eq('app_id', appId)
      .eq('platform', platform)
      .gte('date', dateStr)
      .order('date', { ascending: false })

    history = (metricsHistory || []) as DailyMetricRow[]
  }
  const latest = history[0]
  const oldest = history[history.length - 1]

  const ratingChange =
    latest?.rating != null && oldest?.rating != null ? latest.rating - oldest.rating : 0
  const reviewVelocity =
    history.reduce((sum, m) => sum + (m.review_count || 0), 0) || 0

  let installGrowth = 'stable'
  if (latest && oldest) {
    const latestMin = latest.installs_min ?? 0
    const latestMax = latest.installs_max ?? 0
    const oldestMin = oldest.installs_min ?? 0
    const oldestMax = oldest.installs_max ?? 0
    if (latestMin > oldestMax) installGrowth = 'growing'
    else if (latestMax < oldestMin) installGrowth = 'declining'
  }

  const keywordRankings: AppSnapshot['keywordRankings'] = []
  const searchDepth = platform === 'android' ? 250 : 100

  const KEYWORD_BATCH_SIZE = 3
  for (let i = 0; i < targetKeywords.length; i += KEYWORD_BATCH_SIZE) {
    const batch = targetKeywords.slice(i, i + KEYWORD_BATCH_SIZE)
    const batchResults = await Promise.all(
      batch.map(async (keyword) => {
        let myRank: number | null = null

        if (sb) {
          const { data: rankData } = await sb
            .from('keyword_rankings_history')
            .select('*')
            .eq('keyword', keyword)
            .eq('app_id', appId)
            .eq('platform', platform)
            .order('date', { ascending: false })
            .limit(1)

          const rows = (rankData || []) as KeywordRankRow[]
          myRank = rows[0]?.rank ?? null
        }

        if (myRank == null) {
          try {
            const results = await adapter.search(keyword, searchDepth)
            const position = results.findIndex((r) => r.appId === appId)
            myRank = position === -1 ? null : position + 1
          } catch {
            myRank = null
          }
        }

        return {
          keyword,
          myRank,
          competitorRanks: [] as AppSnapshot['keywordRankings'][number]['competitorRanks'],
        }
      })
    )
    keywordRankings.push(...batchResults)
  }

  const signals = await scanExternalSignals(appInfo.title, appInfo.developer)

  return {
    appId,
    platform,
    title: appInfo.title,
    developer: appInfo.developer,
    current: {
      rating: appInfo.score,
      reviewCount: appInfo.reviews,
      installsRange: appInfo.installs,
      version: appInfo.version,
      lastUpdated: appInfo.updated,
      price: appInfo.priceText,
      category: appInfo.genre,
    },
    trends: {
      ratingChange,
      reviewVelocity,
      installGrowth,
    },
    keywordRankings,
    externalSignals: {
      totalSignalScore: signals.totalSignalScore,
      webMentionCount: signals.webMentions.length,
      youtubeVideos: signals.youtubePresence?.totalVideos || 0,
      youtubeViews: signals.youtubePresence?.totalViews || 0,
      isRunningAds: signals.metaAds?.isRunningAds || false,
    },
  }
}

export async function gatherAllData(
  request: CompetitorReportRequest
): Promise<AppSnapshot[]> {
  const allApps = [request.myApp, ...request.competitors]
  const snapshots: AppSnapshot[] = []
  const APP_BATCH_SIZE = 2

  for (let i = 0; i < allApps.length; i += APP_BATCH_SIZE) {
    const batch = allApps.slice(i, i + APP_BATCH_SIZE)
    const batchSnapshots = await Promise.all(
      batch.map((app) => gatherAppSnapshot(app.appId, app.platform, request.targetKeywords))
    )
    snapshots.push(...batchSnapshots)
    if (i + APP_BATCH_SIZE < allApps.length) {
      await new Promise((r) => setTimeout(r, 250))
    }
  }

  for (const snapshot of snapshots) {
    for (const kw of snapshot.keywordRankings) {
      kw.competitorRanks = snapshots
        .filter((s) => s.appId !== snapshot.appId)
        .map((s) => ({
          appId: s.appId,
          rank: s.keywordRankings.find((k) => k.keyword === kw.keyword)?.myRank ?? null,
        }))
    }
  }

  return snapshots
}
