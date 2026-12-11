# Folicue Community — Security, Role Model & Operations Guide

## 1. Authoritative Role Model

Folicue Community enforces three authoritative roles:

1. **`member`** — Default role for authenticated, email-verified users. Can create posts/comments/tips, edit/delete their own content, like posts, vote on tips, mark accepted solutions on their own `question` posts, and submit reports.
2. **`moderator`** — Can pin/unpin discussions, hide/restore posts and comments, delete violating content, view and process the moderation report queue, and curate/uncurate community tips.
3. **`admin`** — Full moderator capabilities plus designating accepted solutions when needed and provisioning or revoking `moderator` / `admin` roles.

### Primary Owner / Bootstrap Admin
The primary owner email (`process.env.PRIMARY_ADMIN_EMAIL`, defaulting to `nareshchandu27@gmail.com` when `email_verified == true`) and legacy `admins/{uid}` documents are preserved as authoritative `admin` identities in both backend middleware (`src/server/authMiddleware.ts`) and `firestore.rules`.

## 2. Provisioning & Revoking Moderators

Client applications **cannot** create, modify, or delete `userRoles/{uid}` or custom claims.

### Via Trusted Admin API
An authenticated, email-verified `admin` can provision or revoke roles via:

```http
POST /api/community/roles
Authorization: Bearer <ADMIN_FIREBASE_ID_TOKEN>
Content-Type: application/json

{
  "targetUid": "<USER_UID>",
  "role": "moderator"
}
```

- Set `"role": "moderator"` to grant moderator privileges.
- Set `"role": "member"` to revoke moderator/admin privileges.
- This atomically updates Firebase Auth custom claims (`role`, `moderator`, `admin`) and the server-only Firestore `userRoles/{uid}` document.
- The target user's client receives the updated role on next ID token refresh (`getIdToken(true)`) or `/api/community/me` check.

## 3. Fail-Closed Backend Authentication

- `src/server/authMiddleware.ts` verifies Firebase ID tokens via Firebase Admin SDK (`adminAuth.verifyIdToken`).
- If Firebase Admin Auth is unavailable, the backend **fails closed** with `503 Service Unavailable`.
- Development token fallback (`dev_<uid>`) is disabled by default and only permitted when `NODE_ENV !== 'production'` **and** `ALLOW_INSECURE_DEV_AUTH === 'true'`.

## 4. Required Firestore Indexes

Deploy `firestore.indexes.json` alongside `firestore.rules` so non-moderator feed queries (`status in ['active', 'flagged']` + `orderBy('createdAt', 'desc')`) and category-filtered queries execute efficiently.
