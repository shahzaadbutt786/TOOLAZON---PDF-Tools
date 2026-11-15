# Toolazon Firestore Security Specification

## 1. Data Invariants
1. **User Identity Integrity**: A document at `/users/{userId}` or `/registrations/{userId}` can only be created when `request.auth.uid == userId` and `data.uid == userId`.
2. **No Self-Assigned Privileges**: `role` on `/users/{userId}` is strictly constrained to `'user'` on create and immutable on update. Admin access requires `request.auth.token.email_verified == true` matching bootstrapped admin emails (`islam4evergreen@gmail.com` or `toolazon@gmail.com`) or an existing record in `/admins/{uid}`.
3. **PII Protection**: `/users/{userId}` and `/registrations/{userId}` contain emails and names and forbid blanket reads (`allow read: if isSignedIn()` is banned); reads and queries are restricted to the owner (`request.auth.uid == userId` / `resource.data.uid == request.auth.uid`) or verified admins (`isAdmin()`).
4. **Server Timestamp Integrity**: `createdAt` and `updatedAt` are always enforced as `request.time`; `createdAt` is immutable on update.
5. **Action-Based Updates & Strict Keys**: Every `create` enforces `hasAll` + `hasOnly`, and every `update` validates the full entity helper first and restricts mutable fields with `affectedKeys().hasOnly(...)`.
6. **Admin-Only Mailer Webhook Configuration**: `/appSettings/emailConfig` stores only the public Google Apps Script Web App URL (no secrets or SMTP credentials) and can only be written by verified admins (`isAdmin()`).
7. **Processing History Ownership & Immutability**: `/users/{userId}/processingHistory/{historyId}` records are strictly scoped to `request.auth.uid == userId`, require an existing parent `/users/{userId}` document on create, validate bounded strings/sizes and `createdAt == request.time`, and forbid client-side updates.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated user create**: Creating `/users/abc` without `request.auth`.
2. **Impersonation create**: Signed-in user `u1` creating `/users/u2` or setting `uid: "u2"` inside `/users/u1`, or writing to `/users/u2/processingHistory/h1`.
3. **Privilege escalation**: Creating `/users/u1` with `role: "admin"` or updating `role` to `"admin"`.
4. **Shadow field injection**: Creating `/users/u1` or `/users/u1/processingHistory/h1` with an extra undeclared field `isPro: true`.
5. **Client timestamp forgery**: Creating `/users/u1` or `/users/u1/processingHistory/h1` with a past or future `createdAt` not equal to `request.time`.
6. **PII blanket scraping**: User `u1` calling `list` on `/users`, `get` on `/users/u2`, or `list` on `/users/u2/processingHistory`.
7. **Admin email spoofing**: Unverified user (`email_verified: false`) with email `toolazon@gmail.com` attempting to read `/registrations` or write `/appSettings/emailConfig`.
8. **Admin settings tampering**: Regular user `u1` attempting to modify `/appSettings/emailConfig`.
9. **Unsafe webhook scheme**: Admin attempting to write `javascript:alert(1)` into `appsScriptWebhookUrl`.
10. **Registration email tampering**: User `u1` updating `/registrations/u1` to alter `adminEmail` away from `toolazon@gmail.com` or alter `email`.
11. **Oversized string / Denial-of-Wallet**: Submitting a `displayName` > 100 chars, > 40 `favorites` entries, or `fileName` > 200 chars in `processingHistory`.
12. **Path variable poisoning**: Accessing `/users/bad$id` or `/users/u1/processingHistory/bad$id` with characters outside `^[a-zA-Z0-9_\-]+$`.
