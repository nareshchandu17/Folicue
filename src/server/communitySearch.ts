/**
 * Community Search Indexing & Materialized Trending Score Utilities
 */

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'can', 'had', 'her',
  'was', 'one', 'our', 'out', 'day', 'get', 'has', 'him', 'his', 'how', 'its',
  'may', 'new', 'now', 'old', 'see', 'two', 'way', 'who', 'did', 'let', 'put',
  'say', 'she', 'too', 'use', 'with', 'this', 'that', 'from', 'they', 'have',
  'been', 'what', 'when', 'your', 'will', 'more', 'some', 'into', 'than', 'them',
  'then', 'only', 'just', 'over', 'also', 'very', 'here', 'about', 'after',
]);

/**
 * Normalizes text into bounded, lowercase alphanumeric search tokens.
 * Strips punctuation, collapses whitespace, removes 1-char tokens and stop words.
 */
export function tokenizeText(text: string): string[] {
  if (!text) return [];
  const cleaned = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return [];
  const tokens: string[] = [];
  for (const word of cleaned.split(' ')) {
    if (word.length < 2) continue;
    if (STOP_WORDS.has(word)) continue;
    tokens.push(word);
  }
  return tokens;
}

/**
 * Builds a capped deduplicated token index for a post or tip.
 */
export function buildSearchTokens(
  parts: Array<string | null | undefined>,
  maxTokens: number = 60
): string[] {
  const seen = new Set<string>();
  for (const part of parts) {
    if (!part) continue;
    for (const token of tokenizeText(part)) {
      seen.add(token);
      if (seen.size >= maxTokens) {
        return Array.from(seen);
      }
    }
  }
  return Array.from(seen);
}

/**
 * Picks the most selective token (longest token) for Firestore `array-contains` lookup.
 */
export function parseSearchQuery(rawQuery: string): {
  tokens: string[];
  primaryToken: string | null;
} {
  const tokens = Array.from(new Set(tokenizeText(rawQuery))).slice(0, 8);
  if (tokens.length === 0) {
    return { tokens: [], primaryToken: null };
  }
  const primaryToken = tokens.reduce((best, cur) => (cur.length > best.length ? cur : best), tokens[0]);
  return { tokens, primaryToken };
}

/**
 * Checks whether a document's searchable text matches all query tokens.
 */
export function matchesAllQueryTokens(
  searchableFields: Array<string | null | undefined>,
  queryTokens: string[]
): boolean {
  if (queryTokens.length === 0) return true;
  const docTokens = new Set<string>();
  for (const field of searchableFields) {
    if (!field) continue;
    for (const tok of tokenizeText(field)) {
      docTokens.add(tok);
    }
  }
  return queryTokens.every((qt) => {
    if (docTokens.has(qt)) return true;
    // Allow prefix match within the bounded candidate set
    for (const dt of docTokens) {
      if (dt.startsWith(qt)) return true;
    }
    return false;
  });
}

/**
 * Computes a materialized, monotonic trending score:
 *   trendingScore = createdAtHours + log2(1 + likesCount * 2 + commentsCount * 3) * 12 + activityBoostHours
 *
 * - Likes weight: 2, Comments weight: 3 (via log2 dampening so viral posts don't lock the feed forever).
 * - Recency: newer posts start with a higher epoch-hour base, giving new posts visibility.
 * - Recent activity: recent comments/likes add up to 24 hours of boost.
 */
export function computeTrendingScore(params: {
  createdAtMs: number;
  lastActivityMs?: number;
  likesCount: number;
  commentsCount: number;
}): number {
  const createdAtHours = params.createdAtMs / 3_600_000;
  const engagement = Math.max(0, params.likesCount) * 2 + Math.max(0, params.commentsCount) * 3;
  const engagementBoost = Math.log2(1 + engagement) * 12;
  const activityDeltaHours = params.lastActivityMs
    ? Math.max(0, (params.lastActivityMs - params.createdAtMs) / 3_600_000) * 0.25
    : 0;
  const activityBoost = Math.min(24, activityDeltaHours);
  return Math.round((createdAtHours + engagementBoost + activityBoost) * 1000) / 1000;
}
