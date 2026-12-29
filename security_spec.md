# RJEY Car Rental Services — Firestore Security Specification

## 1. Data Invariants
1. **Default Deny**: All unmatched paths are denied for read and write.
2. **Verified Admin Gate**: Admin privileges are granted ONLY when `request.auth != null && request.auth.token.email_verified == true` AND either `request.auth.token.email in ['rjeycarrentalservices@gmail.com', 'odranoel0225@gmail.com']` (bootstrapped owner accounts) or `exists(/databases/$(database)/documents/admins/$(request.auth.uid))`.
3. **PII Isolation (Split Collections)**:
   - `/bookings/{bookingId}` contains customer PII (`customer`, `phone`, `address`, `agreement`) and is strictly readable/updatable/deletable ONLY by verified admins.
   - `/availability/{bookingId}` contains ZERO PII (`id`, `vehicleId`, `start`, `end`, `status`, `updatedAt`) so the public booking storefront can prevent double bookings without leaking renter identities.
   - `/vehicles/{vehicleId}` contains private operational data (GPS IMEI, Traccar ID, live lat/lng, ownership/subcon status, notes) and is admin-only.
   - `/publicVehicles/{vehicleId}` exposes only non-sensitive public rental listing attributes and only for non-draft, online-listed vehicles (`draft == false && onlineBooking == true`).
4. **Atomicity & Relational Integrity**:
   - A public customer reservation write to `/bookings/{bookingId}` MUST reference an existing, active, online-bookable `/publicVehicles/{vehicleId}`, MUST force `status == 'Reserved'` and `verification == 'Pending'`, MUST use `updatedAt == request.time`, and MUST atomically create the matching `/availability/{bookingId}` document in the same batch (`existsAfter`).
   - A public write to `/availability/{bookingId}` MUST atomically create the matching `/bookings/{bookingId}` with identical `vehicleId`, `start`, and `end`, and `status == 'Reserved'`.
5. **Strict Key & Size Enforcement**: Every entity uses an `isValid*` helper enforcing required keys, `hasOnly` allowed keys, field types, string `.size()` bounds, regex ID validation (`^[a-zA-Z0-9_\-]+$`), and server timestamp `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads (All MUST fail with PERMISSION_DENIED)
1. **Unverified Admin Email Spoof**: Authenticated user with `email: 'odranoel0225@gmail.com'` and `email_verified: false` attempts to read `/bookings`.
2. **Non-Admin PII Read**: Unauthenticated visitor or non-admin signed-in user attempts `get` or `list` on `/bookings`.
3. **Non-Admin GPS Fleet Read**: Unauthenticated visitor or non-admin attempts `list` on `/vehicles` to scrape IMEIs and coordinates.
4. **Draft Vehicle Scrape**: Public visitor attempts `get` on `/publicVehicles/{id}` where `draft == true` or `onlineBooking == false`.
5. **Shadow Field Injection on Booking Create**: Public customer submits `/bookings/bk-1` with extra ghost field `isAdminApproved: true`.
6. **Status Shortcutting on Public Booking**: Public customer submits `/bookings/bk-1` with `status: 'Active'` or `verification: 'Verified'`.
7. **Orphaned Booking Create**: Public customer creates `/bookings/bk-1` referencing non-existent `vehicleId: 'veh-fake'`.
8. **Non-Atomic Booking Create (Sync Vulnerability)**: Public customer creates `/bookings/bk-1` without creating `/availability/bk-1` in the same batch.
9. **Fake Availability Block DoS**: Public user creates `/availability/block-1` without a matching `/bookings/block-1` in the same batch.
10. **ID Poisoning / Resource Exhaustion**: Attacker attempts create on `/bookings/{200-char-invalid-id}` or sends a 10KB string in `customer`.
11. **Public Config Tampering**: Non-admin attempts to update `/publicConfig/storefront` (e.g., changing Payment QR or Hero Banner).
12. **Self-Assigned Admin Escalation**: Non-admin user attempts to create `/admins/{theirUid}` to grant themselves admin role.
