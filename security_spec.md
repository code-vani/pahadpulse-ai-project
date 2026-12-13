# PahadPulse AI 2.0 — Firestore Security Specification

## 1. Data Invariants
1. A `UserProfile` document at `/users/{userId}` can only be read by its owner (`request.auth.uid == userId`) or a verified Admin, and a non-admin user can never assign `role: 'admin'`.
2. A `ChatMessage` under `/chat_sessions/{sessionId}/messages/{messageId}` cannot exist unless its parent `/chat_sessions/{sessionId}` exists and belongs to `request.auth.uid`.
3. Every private resource (`user_products`, `notifications`, `chat_sessions`, `profit_calculations`, `saved_reports`, `prediction_logs`) enforces `ownerId == request.auth.uid` on `get`, `list`, `create`, `update`, and `delete`, with `ownerId` immutable on update.
4. All writes require verified email (`request.auth.token.email_verified == true`), server timestamps (`request.time`), strict field allowlists (`hasOnly`), string length bounds, and regex-validated document IDs (`^[a-zA-Z0-9_\-]+$`).
5. Regional shared catalog documents (`products`, `markets`, `tourism_data`, `model_metrics`) require `visibility == 'public'` on `allow list` and admin-only writes.

## 2. Dirty Dozen Attack Vectors (Expected: PERMISSION_DENIED)
1. **Self-Assigned Admin Role**: Creating `/users/attackerUid` with `role: 'admin'` by non-admin user.
2. **Role Escalation Update**: Updating `/users/userUid` `role` from `'farmer'` to `'admin'`.
3. **PII Cross-User Read**: Reading `/users/victimUid` as another authenticated user.
4. **Unverified Email Write**: Creating `/user_products/item1` with `email_verified: false`.
5. **Email Spoofing Admin**: Calling admin-only write on `/products/p1` with admin email claim but `email_verified: false`.
6. **Shadow Ghost Field**: Creating `/profit_calculations/c1` with extra undeclared field `isApproved: true`.
7. **ID Poisoning**: Creating `/user_products/../../../etc` or a 500-char document ID.
8. **Timestamp Forgery**: Creating `/saved_reports/r1` with client-backdated `createdAt` instead of `request.time`.
9. **OwnerId Hijack**: Updating `/notifications/n1` to reassign `ownerId` to another user.
10. **Blanket List Query**: Listing `/notifications` without scoping to `ownerId == request.auth.uid`.
11. **Orphaned Chat Message**: Writing `/chat_sessions/otherUserSession/messages/m1` where parent session belongs to someone else.
12. **Array Exhaustion**: Updating `/users/userUid` with `preferredProducts` having 50 items (> max 10).
