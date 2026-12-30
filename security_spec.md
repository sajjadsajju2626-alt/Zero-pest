# Zero Pest Kerala — Security Specification (Phase 0 TDD)

## 1. Core Data Invariants
1. **Admin Count Hard Lock**: Only document IDs `admin_1`, `admin_2`, and `admin_3` may ever exist inside `/admins`. A 4th admin document is mathematically forbidden.
2. **Confidential Manufacturing Costs**: Manufacturing costs (`mfgCost100`, `mfgCost200`) and `adBufferPerBottle` exist strictly inside `/admin_secrets/product_costs`. Neither public customers nor distribution partners can ever read this document.
3. **Immutable Audit Trail**: Documents inside `/audit_logs` can only be created by verified admins and can never be updated or deleted.
4. **Review Moderation Gate**: Public users may create reviews only with `approved: false` and `featured: false`. Public `list` queries are strictly constrained to `resource.data.approved == true`.
5. **Order Integrity**: Public customers may create orders only with `status: 'pending'`, `channel: 'direct'`, non-empty bounded `items` array (`1..20`), positive `totalAmount`, and server timestamp `request.time`. Only admins may read, update, or delete orders.
6. **Partner Privacy Isolation**: Partners may read and log `-1 Sold` or restock requests strictly for records where `linkedEmail == request.auth.token.email` and `request.auth.token.email_verified == true`.
7. **Zero Spoofed Timestamps**: Every `create` verifies `createdAt == request.time`; every `update` verifies `updatedAt == request.time`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return `PERMISSION_DENIED`)
1. Creating `/admins/admin_4` as an admin (exceeds locked 3-admin cap).
2. Unauthenticated or partner user reading `/admin_secrets/product_costs`.
3. Public user creating a review with `approved: true, featured: true`.
4. Public user listing all reviews without filtering `approved == true`.
5. Public user creating an order with `status: 'delivered'` or `totalAmount: -500`.
6. Public user updating `/store_config/public` to enable COD or change UPI ID.
7. Public user creating an order with an extra ghost field (`isPaid: true`).
8. Partner A reading Partner B's ledger doc in `/partners/{partnerB}`.
9. Non-verified email spoofing the owner email (`email_verified: false`).
10. Admin deleting or updating an existing entry in `/audit_logs/{logId}`.
11. Injecting a 2KB invalid document ID containing special characters (`../../../bad`).
12. Partner modifying their own `pendingDue` downward or changing `priceTier` from `shop` to `dealer`.
