# Security Specification — Firestore Rules

## Data Invariants
1. User sync records under `/users/{userId}` can only be read or created by the verified owner matching `userId == request.auth.uid`, and `role` is locked to `"CUSTOMER"` on client writes.
2. Preference profiles under `/demoProfiles/{profileId}` require `ownerUid == request.auth.uid`, immutable `ownerUid` and `createdAt`, and server-enforced `request.time` timestamps.
3. `/admins/{adminId}` is readable by the verified owner or the designated single `SUPER_ADMIN`; creation, updates, and all admin operations are strictly restricted to the verified designated admin account (`accordionmusic630@gmail.com`).
4. Customer banking accounts under `/customers/{customerId}` can only be read by active admins or the verified owner (`ownerUid == request.auth.uid` or matching verified Google `email`). Customers cannot self-edit `balanceCents` directly except atomically paired with an `APPROVED` transaction via `getAfter` + `lastTxId`; only admins can directly edit customer balances, account status, or delete customer records.
5. Transactions under `/transactions/{txId}` belong to a valid existing `/customers/{customerId}` account. Customers can only create transactions for their own active account and cannot edit, approve, reject, cancel, or delete transactions; only verified admins can edit transaction history fields, update statuses, or delete transactions while keeping `txCode`, `customerId`, `ownerUid`, and `createdAt` immutable.
6. Notifications under `/notifications/{notifId}` can only be read or marked read (`isRead`) by the verified owner or created/managed by admins (or atomically by the owner on transaction creation).
7. Audit logs under `/auditLogs/{logId}` are strictly append-only (`create` by active admins or atomic initial primary admin claim; `update` and `delete` always denied).
8. System state documents under `/system/{docId}` allow admins to record `seedState` and allow a single immutable atomic `primaryAdmin` claim.
9. `/pendingOnboarding/{userId}` allows a signed-in user matching `request.auth.uid == userId` to store and retrieve their own registration onboarding details during email verification, and deletes once activated (`list` is always denied).
10. `/contactMessages/{msgId}` allows creating support inquiries (`ownerUid == request.auth.uid` for signed-in users or `ownerUid == 'public'` for visitors), while reads are strictly restricted to the verified owner (`get`) and the active `SUPER_ADMIN` (`get`/`list`), and updates/deletes are always denied.
11. `/test/connection` allows single-document `get` for connection health probing and denies all writes and list queries.

## Adversarial Payloads Tested ("Dirty Dozen")
1. Unauthenticated read/write on `/customers/{id}` -> `PERMISSION_DENIED`
2. Unverified email user writing `/customers/{id}` -> `PERMISSION_DENIED`
3. Customer attempting to directly set `balanceCents: 999999` on `/customers/{uid}` without an atomic `lastTxId` transaction -> `PERMISSION_DENIED`
4. Customer attempting to change `status: "ACTIVE"` from `"SUSPENDED"` on `/customers/{uid}` -> `PERMISSION_DENIED`
5. Shadow field injection `{ ..., isAdmin: true }` on `/customers/{id}` or `/users/{uid}` -> `PERMISSION_DENIED`
6. Customer attempting to update `/transactions/{txId}` status from `"PENDING"` to `"APPROVED"` -> `PERMISSION_DENIED`
7. Customer attempting to delete `/customers/{id}` or `/auditLogs/{logId}` -> `PERMISSION_DENIED`
8. Admin attempting to `update` or `delete` an immutable record in `/auditLogs/{logId}` -> `PERMISSION_DENIED`
9. Forged client timestamp `{ createdAt: "2020-01-01" }` instead of `request.time` -> `PERMISSION_DENIED`
10. Invalid document ID (`>128` chars or special chars like `../`) -> `PERMISSION_DENIED`
11. Unbounded `list` query on `/customers` or `/transactions` by a non-admin -> `PERMISSION_DENIED`
12. Client write attempt to `/admins/{uid}` by a non-bootstrapped-admin -> `PERMISSION_DENIED`
