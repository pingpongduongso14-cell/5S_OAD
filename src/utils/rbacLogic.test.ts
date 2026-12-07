import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  MAX_ASSIGNED_AREAS,
  ROLE_META,
  canEditFiveS,
  canManageAccess,
  canManageCatalog,
  canOperateAreaFiveS,
  canUploadAreaEvidence,
  emailToDocId,
  normalizeEmail,
  resolveEffectiveAccess,
  sanitizeAssignedAreaIds,
  validateAccessRequestInput,
  validateAuthorizedUserInput,
} from './rbacLogic.ts';

test('emailToDocId produces deterministic Firestore-safe keys matching rules CEL', () => {
  assert.equal(emailToDocId('  PingPongDuongSo14@Gmail.COM '), 'pingpongduongso14_gmail_com');
  assert.equal(emailToDocId('nhan.vien+5s@company-vn.com'), 'nhan_vien_5s_company-vn_com');
  assert.equal(normalizeEmail(' Test@Example.COM '), 'test@example.com');
});

test('resolveEffectiveAccess grants admin to verified bootstrapped owner even without doc', () => {
  const result = resolveEffectiveAccess(BOOTSTRAPPED_ADMIN_EMAIL, true, null, 'Chủ hệ thống');
  assert.equal(result.authorized, true);
  assert.equal(result.role, 'admin');
  assert.equal(result.isBootstrappedAdmin, true);
  assert.equal(result.reason, 'ok');
  assert.equal(canManageCatalog(result.role), true);
  assert.equal(canOperateAreaFiveS(result.role, result.assignedAreaIds, 'area-any'), true);
});

test('resolveEffectiveAccess rejects unverified bootstrapped admin email (anti-spoof)', () => {
  const result = resolveEffectiveAccess(BOOTSTRAPPED_ADMIN_EMAIL, false, null, 'Spoofer');
  assert.equal(result.authorized, false);
  assert.equal(result.role, null);
  assert.equal(result.reason, 'unverified_email');
});

test('scoped auditor permissions strictly limit operations to assignedAreaIds and deny catalog edits', () => {
  const activeAuditor = resolveEffectiveAccess('auditor@company.vn', true, {
    role: 'auditor',
    status: 'active',
    displayName: 'Nguyễn Văn A',
    department: 'Lab Hóa',
    assignedAreaIds: ['area-line-a', 'area-qc-lab', 'area-line-a', 'invalid id!'],
  });
  assert.equal(activeAuditor.authorized, true);
  assert.equal(activeAuditor.role, 'auditor');
  assert.deepEqual(activeAuditor.assignedAreaIds, ['area-line-a', 'area-qc-lab']);

  // Cannot manage access or catalog (DATA, Archive, Sheets, Personnel)
  assert.equal(canManageAccess(activeAuditor.role), false);
  assert.equal(canManageCatalog(activeAuditor.role), false);
  assert.equal(canEditFiveS(activeAuditor.role), true);

  // Can operate BHVS & upload evidence ONLY in assigned areas
  assert.equal(canOperateAreaFiveS(activeAuditor.role, activeAuditor.assignedAreaIds, 'area-line-a'), true);
  assert.equal(canUploadAreaEvidence(activeAuditor.role, activeAuditor.assignedAreaIds, 'area-qc-lab'), true);

  // Cannot operate BHVS or upload evidence in unassigned areas
  assert.equal(canOperateAreaFiveS(activeAuditor.role, activeAuditor.assignedAreaIds, 'area-warehouse'), false);
  assert.equal(canUploadAreaEvidence(activeAuditor.role, activeAuditor.assignedAreaIds, 'area-warehouse'), false);

  // Unassigned auditor has no editable areas
  const unassignedAuditor = resolveEffectiveAccess('new.auditor@company.vn', true, {
    role: 'auditor',
    status: 'active',
    displayName: 'Lê Thị B',
    department: 'Lab Vi sinh',
  });
  assert.deepEqual(unassignedAuditor.assignedAreaIds, []);
  assert.equal(canOperateAreaFiveS(unassignedAuditor.role, unassignedAuditor.assignedAreaIds, 'area-line-a'), false);
});

test('viewer and revoked users are denied all write operations', () => {
  const activeViewer = resolveEffectiveAccess('viewer@company.vn', true, {
    role: 'viewer',
    status: 'active',
    displayName: 'Trần Thị B',
    department: 'Ban giám đốc',
    assignedAreaIds: ['area-line-a'],
  });
  assert.equal(activeViewer.authorized, true);
  assert.deepEqual(activeViewer.assignedAreaIds, []);
  assert.equal(canEditFiveS(activeViewer.role), false);
  assert.equal(canManageAccess(activeViewer.role), false);
  assert.equal(canManageCatalog(activeViewer.role), false);
  assert.equal(canOperateAreaFiveS(activeViewer.role, ['area-line-a'], 'area-line-a'), false);

  const revokedUser = resolveEffectiveAccess('revoked@company.vn', true, {
    role: 'admin',
    status: 'revoked',
    displayName: 'Cựu nhân viên',
    department: 'KCS',
  });
  assert.equal(revokedUser.authorized, false);
  assert.equal(revokedUser.reason, 'revoked');

  const missingUser = resolveEffectiveAccess('stranger@gmail.com', true, null);
  assert.equal(missingUser.authorized, false);
  assert.equal(missingUser.reason, 'not_authorized');
});

test('validateAuthorizedUserInput enforces blueprint bounds, assignedAreaIds sanitization, and owner protection', () => {
  const valid = validateAuthorizedUserInput({
    email: 'Staff@Company.VN ',
    displayName: ' Lê Minh ',
    department: 'Tổ 5S',
    role: 'auditor',
    status: 'active',
    note: 'Chấm xưởng A',
    assignedAreaIds: ['area-line-a', 'area-line-a', 'area-qc-lab'],
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.value.email, 'staff@company.vn');
    assert.equal(valid.value.displayName, 'Lê Minh');
    assert.deepEqual(valid.value.assignedAreaIds, ['area-line-a', 'area-qc-lab']);
  }

  // Non-auditor roles clear assignedAreaIds automatically
  const viewerValid = validateAuthorizedUserInput({
    email: 'viewer@company.vn',
    displayName: 'Viewer',
    department: 'QA',
    role: 'viewer',
    status: 'active',
    note: '',
    assignedAreaIds: ['area-line-a'],
  });
  assert.equal(viewerValid.ok, true);
  if (viewerValid.ok) {
    assert.deepEqual(viewerValid.value.assignedAreaIds, []);
  }

  // Too many assigned areas rejected
  const tooManyAreas = validateAuthorizedUserInput({
    email: 'ok@company.vn',
    displayName: 'A',
    department: 'Lab',
    role: 'auditor',
    status: 'active',
    note: '',
    assignedAreaIds: Array.from({ length: MAX_ASSIGNED_AREAS + 1 }, (_, i) => `area-${i}`),
  });
  assert.equal(tooManyAreas.ok, false);

  const badEmail = validateAuthorizedUserInput({
    email: 'not-an-email',
    displayName: 'A',
    department: '',
    role: 'viewer',
    status: 'active',
    note: '',
  });
  assert.equal(badEmail.ok, false);

  const demoteOwner = validateAuthorizedUserInput({
    email: BOOTSTRAPPED_ADMIN_EMAIL,
    displayName: 'Owner',
    department: 'Admin',
    role: 'viewer',
    status: 'revoked',
    note: '',
  });
  assert.equal(demoteOwner.ok, false);

  const hugeNote = validateAuthorizedUserInput({
    email: 'ok@company.vn',
    displayName: 'A',
    department: '',
    role: 'viewer',
    status: 'active',
    note: 'x'.repeat(301),
  });
  assert.equal(hugeNote.ok, false);
});

test('sanitizeAssignedAreaIds filters invalid IDs and deduplicates', () => {
  assert.deepEqual(
    sanitizeAssignedAreaIds(['area-1', 'area-2', 'area-1', 'bad/id', '  area-3  ', 123]),
    ['area-1', 'area-2', 'area-3'],
  );
  assert.match(ROLE_META.auditor.description, /phạm vi được phân công/i);
});

test('validateAccessRequestInput enforces required fields and maxLength bounds', () => {
  const ok = validateAccessRequestInput({
    displayName: 'Phạm Văn C',
    department: 'Phòng Hành chính',
    reason: 'Cần xem báo cáo 5S tuần',
  });
  assert.equal(ok.ok, true);

  const missingDept = validateAccessRequestInput({
    displayName: 'Phạm Văn C',
    department: '   ',
    reason: '',
  });
  assert.equal(missingDept.ok, false);

  const hugeReason = validateAccessRequestInput({
    displayName: 'Phạm Văn C',
    department: 'KCS',
    reason: 'r'.repeat(301),
  });
  assert.equal(hugeReason.ok, false);
});
