# Security Specification — Travel Companion Firestore

## 1. Data Invariants
1. **Owner-Only Personal Data**: `/users/{userId}`, `/users/{userId}/countrySnapshots/{countryCode}`, and `/users/{userId}/tripRefs/{tripId}` are strictly readable and writable ONLY by `request.auth.uid == userId` with `email_verified == true`.
2. **Master Gate for Shared Trips**: Access to `/sharedTrips/{tripId}/expenses/{expenseId}` and `/sharedTrips/{tripId}/stops/{stopId}` strictly requires an existing membership document at `/sharedTrips/{tripId}/members/{request.auth.uid}`. Revoking a member removes all subcollection access immediately.
3. **No Unscoped Listing of Shared Trips**: `/sharedTrips` denies `list` queries; users discover their trips solely via their private `/users/{userId}/tripRefs` index or direct invite-code lookup (`get`).
4. **Immutable Ownership & Temporal Integrity**: `ownerId`, `paidByUid`, `addedByUid`, `createdAt`, and `joinedAt` cannot be spoofed on creation or mutated on update. All timestamps must equal `request.time`.
5. **Bounded Payloads**: Every string enforces `.size()` limits; every array enforces `.size() <= MAX` and element type checks; every document ID enforces `isValidId()` (`^[a-zA-Z0-9_\-]+$`, `<= 128`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated read** of `/users/alice/countrySnapshots/JP` -> `PERMISSION_DENIED`.
2. **Cross-user read** of `/users/alice/countrySnapshots/JP` by `bob` -> `PERMISSION_DENIED`.
3. **Unverified email write** (`email_verified: false`) to `/users/alice` -> `PERMISSION_DENIED`.
4. **Shadow ghost field** (`isAdmin: true`) injected into `/users/alice/countrySnapshots/JP` -> `PERMISSION_DENIED`.
5. **Owner spoofing** creating `/sharedTrips/JP-TEST1` with `ownerId: "victim"` as `attacker` -> `PERMISSION_DENIED`.
6. **Self-assigned owner role** joining `/sharedTrips/JP-TEST1/members/attacker` with `role: "owner"` -> `PERMISSION_DENIED`.
7. **Non-member expense read/write** on `/sharedTrips/JP-TEST1/expenses/e1` -> `PERMISSION_DENIED`.
8. **Blanket list scraping** of `/sharedTrips` collection -> `PERMISSION_DENIED`.
9. **Client-forged timestamp** (`createdAt: 2020-01-01`) on `/sharedTrips/JP-TEST1/expenses/e1` -> `PERMISSION_DENIED`.
10. **Immutable owner mutation** changing `ownerId` on `/sharedTrips/JP-TEST1` update -> `PERMISSION_DENIED`.
11. **Value poisoning** updating `/sharedTrips/JP-TEST1/stops/s1` `isVisited` to `"hacked"` (string instead of boolean) -> `PERMISSION_DENIED`.
12. **Resource exhaustion / oversized payload** sending a 500-char `title` or 200-char document ID -> `PERMISSION_DENIED`.
