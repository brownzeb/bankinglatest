# Security Specification — Firestore Rules

## Data Invariants
1. User sync records under `/users/{userId}` can only be read or created by the verified owner matching `userId == request.auth.uid`, and `role` is locked to `"CUSTOMER"` on client writes (no self-assigned admin privilege escalation).
2. Preference profiles under `/demoProfiles/{profileId}` require `ownerUid == request.auth.uid`, immutable `ownerUid` and `createdAt`, and server-enforced `request.time` timestamps.
3. `/admins/{adminId}` is strictly read-only for the verified owner/admin; client writes are denied to prevent self-promotion.
4. `/test/connection` allows single-document `get` for connection health probing and denies all writes and list queries.

## Adversarial Payloads Tested
1. Unauthenticated read/write on `/users/{uid}` -> `PERMISSION_DENIED`
2. Unverified email user writing `/users/{uid}` -> `PERMISSION_DENIED`
3. Self-promotion payload `{ role: "SUPER_ADMIN" }` on `/users/{uid}` -> `PERMISSION_DENIED`
4. Shadow field injection `{ uid, email, displayName, role: "CUSTOMER", isAdmin: true, ... }` -> `PERMISSION_DENIED`
5. Spoofed `uid` mismatch `{ uid: "other_user" }` -> `PERMISSION_DENIED`
6. Forged client timestamp `{ createdAt: "2020-01-01" }` instead of `request.time` -> `PERMISSION_DENIED`
7. Oversized `displayName` (>120 chars) -> `PERMISSION_DENIED`
8. Invalid document ID (>128 chars or special chars) -> `PERMISSION_DENIED`
9. Cross-user `get` on `/demoProfiles/{otherId}` -> `PERMISSION_DENIED`
10. Unbounded `list` query on `/users` -> `PERMISSION_DENIED`
11. Mutating immutable `ownerUid` on `/demoProfiles/{id}` update -> `PERMISSION_DENIED`
12. Client write attempt to `/admins/{uid}` -> `PERMISSION_DENIED`
