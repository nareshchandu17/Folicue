# Folicue Community — Phase 2 Data Architecture, Search & Scalability

## 1. Cursor-Based Feed Pagination
- **Endpoint:** `GET /api/community/posts?sort=...&category=...&q=...&limit=20&cursor=...`
- **Default Page Size:** `20` (configurable up to `50`).
- **Resilient Cursors:** Cursors encode `{ id, sortVal, createdAtMs }` in `base64url`. The backend resolves `doc(cursor.id)` for `startAfter(cursorSnap)` and falls back to `startAfter(sortVal, Timestamp.fromMillis(createdAtMs))` if the boundary document was deleted between requests.
- **Pinned Posts:** Bounded separately (`where('isPinned', '==', true)`, `limit(10)`) on initial feed load and deduplicated in `useForum()`, ensuring pinned posts remain visible even when older than the 20-item page window.
- **Feed Types:** `trending`, `newest`, `unanswered` (`category == 'question' && commentsCount == 0`), `solved` (`isSolved == true`), and `my-posts` (`userId == actor.uid`), all combinable with category filters.

## 2. Materialized Trending Score
`trendingScore` is maintained server-side on `createForumPost`, `togglePostLike`, `createComment`, and `deleteComment` (and blocked from client writes in `firestore.rules`):

```ts
trendingScore =
  createdAtHours +
  Math.log2(1 + likesCount * 2 + commentsCount * 3) * 12 +
  Math.min(24, Math.max(0, (lastActivityMs - createdAtMs) / 3_600_000) * 0.25)
```

- **Properties:** Likes weight `2`, comments weight `3` (log-dampened), new posts start with a higher epoch-hour base so fresh posts surface naturally, and recent activity adds up to 24 hours of boost.

## 3. Search Architecture & Limitations
- **Token Index:** `searchTokens: string[]` is computed server-side on create/edit for `forumPosts` (max 60 tokens) and `communityTips` (max 40 tokens) from normalized title, content, plantTag/category, and author display name (punctuation stripped, lowercased, 1-char & stop words removed).
- **Query Execution:** `GET /api/community/posts?q=...` and `GET /api/community/tips?q=...` query Firestore via `array-contains` on the longest query token, then filter the bounded candidate set for multi-word token/prefix matching while respecting category filters and hiding `hidden`/`deleted` posts from non-moderators.
- **Honest Limitations:** Without an external full-text search engine (e.g., Algolia/Typesense), Firestore `array-contains` does not support exact phrase proximity matching, typo tolerance/fuzzy matching, or BM25 relevance ranking.

## 4. Firebase Storage Media Lifecycle (`storage.rules`)
- **Paths:** `community/{userId}/{scope}/{assetId}.{ext}` where `scope` is `posts | comments | tips`.
- **Validation:** Client validates MIME type (`image/jpeg|png|webp|gif`), raw size (`<= 15 MB`), image decode & dimensions (`16x16` to `10000x10000`), and compresses before upload. `storage.rules` enforces `request.auth.uid == userId`, `email_verified == true`, `<= 5 MB`, and `image/(jpeg|png|webp|gif)`.
- **Cleanup & Legacy Compatibility:** Failed post/comment submissions trigger client cleanup (`deleteCommunityMedia`); post/comment/tip deletion and image replacement trigger server-side Storage cleanup (`safeDeleteStorageObject`). Historical posts with Base64 `data:image/...` URLs remain readable and render normally without destructive migration.

## 5. Community Notifications & Rate Limiting
- **Idempotent Notifications:** Created server-side in `notifications` using deterministic IDs (`notif_comment_{postId}_{commentId}`, `notif_reply_{postId}_{commentId}_{uid}`, `notif_solution_{postId}_{commentId}`, `notif_report_{reportId}_{status}`) with `.create()` so retries never duplicate notifications. Self-interactions never generate notifications.
- **Rate Limiting:** `src/server/rateLimiter.ts` enforces per-user sliding-window limits (`30` writes/min, `10` reports/10min) returning `429 Too Many Requests` with `Retry-After`.
