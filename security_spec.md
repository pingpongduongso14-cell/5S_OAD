# Security Specification — 5S Login Access Control (RBAC) & Scoped Auditor Operations

## 1. Data Invariants
1. **Default Deny**: Every unspecified Firestore path denies all reads and writes.
2. **Email Verification Gate**: All access checks and writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **RBAC Authority (Master Source of Truth)**:
   - **Admin**: Bootstrapped verified owner (`pingpongduongso14@gmail.com`) OR active `authorizedUsers/{emailKey}` with `role == 'admin' && status == 'active'`. Full read/write across `authorizedUsers`, `accessRequests`, `fiveSAreas`, `fiveSItems`, `fiveSMonthlyRecords`, and `fiveSBackups`.
   - **Scoped Auditor (`auditor` — Nhân sự thực hiện 5S)**: Active `authorizedUsers/{emailKey}` with `role == 'auditor' && status == 'active'`.
     - Read-only across `fiveSAreas`, `fiveSItems`, `fiveSMonthlyRecords`, `fiveSBackups`.
     - STRICTLY DENIED all writes to `fiveSAreas`, `fiveSItems`, `fiveSBackups`, `authorizedUsers`, and `accessRequests` (except own request when unauthorized).
     - May ONLY create/update `fiveSMonthlyRecords/{recordId}` when `areaId` is listed in their `authorizedUsers/{emailKey}.assignedAreaIds`.
     - May ONLY modify `checks`, `evidenceMeta`, `updatedBy`, `updatedAt` on existing `fiveSMonthlyRecords` (NEVER `personnel`, `monthKey`, or `areaId`), and on new record creation `personnel` fields must remain empty strings.
   - **Viewer (`viewer` — Chỉ xem báo cáo)**: Active `authorizedUsers/{emailKey}` with `status == 'active'`. Strictly read-only across all shared 5S workspace collections.
4. **PII Isolation**:
   - `authorizedUsers/{emailKey}` contains user email addresses. Only admins may `list` the collection; non-admin signed-in users may ONLY `get` the single document matching their own verified email key.
   - `accessRequests/{requestId}` contains requester emails. Non-admin users may ONLY `get` or `list` records where `uid == request.auth.uid`.
   - Shared workspace collections (`fiveSAreas`, `fiveSItems`, `fiveSMonthlyRecords`, `fiveSBackups`) contain NO email/phone/PII fields and are strictly gated behind `isActiveAuthorizedUser()`.
5. **Temporal, Immutability & Schema Integrity**:
   - `createdAt` / `updatedAt` MUST equal `request.time`.
   - `fiveSBackups` documents are immutable (`allow update: if false;`) and creatable/deletable strictly by admins.
   - `fiveSMonthlyRecords` document IDs MUST match `monthKey + '__' + areaId`.
   - `assignedAreaIds` is bounded to `<= 50` valid ID strings; all strings and maps enforce strict `.size()` bounds and `keys().hasOnly(...)` rejects ghost/shadow fields.

## 2. The "Dirty Dozen" Attack Payloads (All MUST return PERMISSION_DENIED)
1. **Unauthenticated read of `authorizedUsers` or `fiveSAreas`**: `GET /fiveSAreas/area-line-a` without auth.
2. **Unverified email admin spoof**: `GET /authorizedUsers` or `WRITE /fiveSAreas/kv-1` with `email_verified = false`.
3. **Revoked user accessing shared 5S data**: User with `authorizedUsers/{emailKey}.status == 'revoked'` calling `LIST /fiveSAreas` or `GET /fiveSBackups/b1`.
4. **Viewer write escalation**: User with `role == 'viewer', status == 'active'` attempting `UPDATE /fiveSMonthlyRecords/2026-12__area-line-a`.
5. **Auditor catalog tampering**: Active `auditor` attempting `CREATE/UPDATE/DELETE` on `/fiveSAreas/area-line-a` or `/fiveSItems/item-1`.
6. **Auditor backup creation/deletion**: Active `auditor` attempting `CREATE` or `DELETE` on `/fiveSBackups/b1`.
7. **Auditor cross-area write (out of assigned scope)**: Active `auditor` with `assignedAreaIds: ['area-line-a']` attempting `UPDATE /fiveSMonthlyRecords/2026-12__area-warehouse`.
8. **Auditor personnel tampering**: Active `auditor` assigned to `area-line-a` attempting `UPDATE /fiveSMonthlyRecords/2026-12__area-line-a` modifying `personnel.approver`.
9. **Cross-user PII read**: Non-admin `GET /authorizedUsers/other_user_gmail_com`.
10. **Shadow / Ghost field injection**: Admin `CREATE /fiveSAreas/kv-1` with extra field `isAdminOverride: true`, or `authorizedUsers` with invalid `assignedAreaIds` (> 50 entries or non-string item).
11. **ID Poisoning & Spoofed Identity**: `CREATE /fiveSMonthlyRecords/wrong_id` failing `monthKey + '__' + areaId`, or `updatedBy != request.auth.uid`.
12. **Client Timestamp Forgery & Backup Mutation**: `CREATE /fiveSBackups/b1` with `createdAt != request.time`, or `UPDATE /fiveSBackups/b1`.
