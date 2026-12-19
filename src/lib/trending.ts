/**
 * Configurable ranking for MemeCraft feeds.
 *
 * Score     = 3*upvotes - 2*downvotes + 2*comments + 4*shares + log(1 + qualifiedViews)
 * HotScore  = Score / (AgeHours + 2)^1.5
 *
 * Pure functions only — the trending worker (workers/trending.worker.ts) and the
 * inline recomputation helpers call these so scores stay consistent everywhere.
 */

export interface EngagementStats {
  upvotes: number
  downvotes: number
  commentCount: number
  shareCount: number
  qualifiedViews: number
}

export const RANKING_WEIGHTS = {
  upvote: 3,
  downvote: -2,
  comment: 2,
  share: 4,
} as const

export function baseScore(stats: EngagementStats): number {
  const viewsTerm = Math.log1p(Math.max(0, stats.qualifiedViews)) // log(1 + qualifiedViews), weight 1 per spec
  return (
    RANKING_WEIGHTS.upvote * stats.upvotes +
    RANKING_WEIGHTS.downvote * stats.downvotes +
    RANKING_WEIGHTS.comment * stats.commentCount +
    RANKING_WEIGHTS.share * stats.shareCount +
    viewsTerm
  )
}

export function ageHoursSince(date: Date | string, now: Date = new Date()): number {
  const t = typeof date === 'string' ? new Date(date).getTime() : date.getTime()
  return Math.max(0, (now.getTime() - t) / 3_600_000)
}

export function hotScore(
  stats: EngagementStats,
  publishedAt: Date | string | null,
  createdAt: Date | string,
  now: Date = new Date(),
): number {
  const reference = publishedAt ?? createdAt
  const age = ageHoursSince(reference, now)
  return baseScore(stats) / Math.pow(age + 2, 1.5)
}

/**
 * Engagement velocity: recent signals count more. Used as a tie-breaker boost
 * for the Trending feed (posts gaining traction right now).
 */
export function velocityBoost(recentUpvotes: number, recentComments: number): number {
  return recentUpvotes * 0.5 + recentComments * 0.75
}

export function computeScores(
  stats: EngagementStats,
  publishedAt: Date | string | null,
  createdAt: Date | string,
  now: Date = new Date(),
) {
  const score = baseScore(stats)
  const hot = hotScore(stats, publishedAt, createdAt, now)
  return { trendingScore: score, hotScore: hot }
}
