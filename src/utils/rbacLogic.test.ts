import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_ROLES,
  BOOTSTRAPPED_ADMIN_EMAIL,
  MAX_ASSIGNED_AREAS,
  ROLE_META,
  canAccessProposals,
  canCreateProposal,
  canEditFiveS,
  canEvaluateEvidence,
  canManageAccess,
  canManageCatalog,
  canOperateAreaFiveS,
  canUploadAreaEvidence,
  canVerifyPersonnel,
  emailToDocId,
  formatRolesLabel,
  getPrimaryRole,
  isScopedAuditorOnly,
  normalizeEmail,
  normalizeRoles,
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
  assert.deepEqual(result.roles, ['admin']);
  assert.equal(result.isBootstrappedAdmin, true);
  assert.equal(result.reason, 'ok');
  assert.equal(canManageCatalog(result.roles), true);
  assert.equal(canVerifyPersonnel(result.roles), true);
  assert.equal(canOperateAreaFiveS(result.roles, result.assignedAreaIds, 'area-any'), true);
});

test('resolveEffectiveAccess rejects unverified bootstrapped admin email (anti-spoof)', () => {
  const result = resolveEffectiveAccess(BOOTSTRAPPED_ADMIN_EMAIL, false, null, 'Spoofer');
  assert.equal(result.authorized, false);
  assert.equal(result.role, null);
  assert.deepEqual(result.roles, []);
  assert.equal(result.reason, 'unverified_email');
});

test('supervisor (Giám sát) role operates on all areas and personnel sign-off without catalog or RBAC admin', () => {
  const sup = resolveEffectiveAccess('supervisor@company.vn', true, {
    role: 'supervisor',
    roles: ['supervisor'],
    status: 'active',
    displayName: 'Trần Giám Sát',
    department: 'Lab QA',
  });
  assert.equal(sup.authorized, true);
  assert.equal(sup.role, 'supervisor');
  assert.deepEqual(sup.roles, ['supervisor']);
  assert.equal(ROLE_META.supervisor.label, 'Giám sát');
  assert.equal(canEditFiveS(sup.roles), true);
  assert.equal(canVerifyPersonnel(sup.roles), true);
  assert.equal(canOperateAreaFiveS(sup.roles, [], 'area-any'), true);
  assert.equal(canUploadAreaEvidence(sup.roles, [], 'area-any'), true);
  assert.equal(canManageCatalog(sup.roles), false);
  assert.equal(canManageAccess(sup.roles), false);
  assert.equal(isScopedAuditorOnly(sup.roles), false);
});

test('multi-role assignments compute additive union permissions and canonical precedence', () => {
  assert.deepEqual(ALL_ROLES, ['admin', 'supervisor', 'auditor', 'viewer']);
  assert.deepEqual(normalizeRoles(['viewer', 'supervisor', 'auditor', 'supervisor']), [
    'supervisor',
    'auditor',
    'viewer',
  ]);
  assert.equal(getPrimaryRole(['viewer', 'auditor']), 'auditor');
  assert.equal(
    formatRolesLabel(['auditor', 'supervisor'], 'full'),
    'Giám sát + Nhân sự thực hiện 5S',
  );
  assert.equal(formatRolesLabel(['admin', 'supervisor'], 'short'), 'Quản trị + Giám sát');

  // Staff holding Giám sát + Nhân sự thực hiện 5S
  const dualSupAuditor = resolveEffectiveAccess('dual@company.vn', true, {
    role: 'supervisor',
    roles: ['auditor', 'supervisor'],
    status: 'active',
    displayName: 'Nguyễn Đa Nhiệm',
    department: 'Lab Hóa',
    assignedAreaIds: ['area-line-a'],
  });
  assert.equal(dualSupAuditor.authorized, true);
  assert.equal(dualSupAuditor.role, 'supervisor');
  assert.deepEqual(dualSupAuditor.roles, ['supervisor', 'auditor']);
  assert.deepEqual(dualSupAuditor.assignedAreaIds, ['area-line-a']);
  assert.equal(canVerifyPersonnel(dualSupAuditor.roles), true);
  assert.equal(canOperateAreaFiveS(dualSupAuditor.roles, dualSupAuditor.assignedAreaIds, 'area-other'), true);
  assert.equal(canManageAccess(dualSupAuditor.roles), false);
  assert.equal(isScopedAuditorOnly(dualSupAuditor.roles), false);

  // Staff holding Nhân sự thực hiện 5S + Chỉ xem báo cáo stays scoped to assignedAreaIds
  const auditorViewer = resolveEffectiveAccess('av@company.vn', true, {
    role: 'auditor',
    roles: ['viewer', 'auditor'],
    status: 'active',
    displayName: 'Lê Thực Hiện',
    department: 'Lab Vi sinh',
    assignedAreaIds: ['area-qc-lab'],
  });
  assert.deepEqual(auditorViewer.roles, ['auditor', 'viewer']);
  assert.equal(isScopedAuditorOnly(auditorViewer.roles), true);
  assert.equal(canVerifyPersonnel(auditorViewer.roles), false);
  assert.equal(canOperateAreaFiveS(auditorViewer.roles, auditorViewer.assignedAreaIds, 'area-qc-lab'), true);
  assert.equal(canOperateAreaFiveS(auditorViewer.roles, auditorViewer.assignedAreaIds, 'area-line-a'), false);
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
  assert.deepEqual(activeAuditor.roles, ['auditor']);
  assert.deepEqual(activeAuditor.assignedAreaIds, ['area-line-a', 'area-qc-lab']);

  // Cannot manage access, catalog, or personnel verification
  assert.equal(canManageAccess(activeAuditor.roles), false);
  assert.equal(canManageCatalog(activeAuditor.roles), false);
  assert.equal(canVerifyPersonnel(activeAuditor.roles), false);
  assert.equal(canEditFiveS(activeAuditor.roles), true);
  assert.equal(isScopedAuditorOnly(activeAuditor.roles), true);

  // Can operate BHVS & upload evidence ONLY in assigned areas
  assert.equal(canOperateAreaFiveS(activeAuditor.roles, activeAuditor.assignedAreaIds, 'area-line-a'), true);
  assert.equal(canUploadAreaEvidence(activeAuditor.roles, activeAuditor.assignedAreaIds, 'area-qc-lab'), true);

  // Cannot operate BHVS or upload evidence in unassigned areas
  assert.equal(canOperateAreaFiveS(activeAuditor.roles, activeAuditor.assignedAreaIds, 'area-warehouse'), false);
  assert.equal(canUploadAreaEvidence(activeAuditor.roles, activeAuditor.assignedAreaIds, 'area-warehouse'), false);

  // Unassigned auditor has no editable areas
  const unassignedAuditor = resolveEffectiveAccess('new.auditor@company.vn', true, {
    role: 'auditor',
    status: 'active',
    displayName: 'Lê Thị B',
    department: 'Lab Vi sinh',
  });
  assert.deepEqual(unassignedAuditor.assignedAreaIds, []);
  assert.equal(canOperateAreaFiveS(unassignedAuditor.roles, unassignedAuditor.assignedAreaIds, 'area-line-a'), false);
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
  assert.deepEqual(activeViewer.roles, ['viewer']);
  assert.deepEqual(activeViewer.assignedAreaIds, []);
  assert.equal(canEditFiveS(activeViewer.roles), false);
  assert.equal(canManageAccess(activeViewer.roles), false);
  assert.equal(canManageCatalog(activeViewer.roles), false);
  assert.equal(canVerifyPersonnel(activeViewer.roles), false);
  assert.equal(canEvaluateEvidence(activeViewer.roles), false);
  assert.equal(canOperateAreaFiveS(activeViewer.roles, ['area-line-a'], 'area-line-a'), false);
  assert.equal(canEvaluateEvidence(['admin']), true);
  assert.equal(canEvaluateEvidence(['supervisor']), true);
  assert.equal(canEvaluateEvidence(['auditor', 'viewer']), false);

  const revokedUser = resolveEffectiveAccess('revoked@company.vn', true, {
    role: 'admin',
    roles: ['admin', 'supervisor'],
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

test('validateAuthorizedUserInput enforces multi-role validation, assignedAreaIds sanitization, and owner protection', () => {
  const validMulti = validateAuthorizedUserInput({
    email: 'Staff@Company.VN ',
    displayName: ' Lê Minh ',
    department: 'Lab Hóa',
    role: 'auditor',
    roles: ['auditor', 'supervisor'],
    status: 'active',
    note: 'Kiêm nhiệm Giám sát & Thực hiện',
    assignedAreaIds: ['area-line-a', 'area-line-a', 'area-qc-lab'],
  });
  assert.equal(validMulti.ok, true);
  if (validMulti.ok) {
    assert.equal(validMulti.value.email, 'staff@company.vn');
    assert.equal(validMulti.value.displayName, 'Lê Minh');
    assert.equal(validMulti.value.role, 'supervisor');
    assert.deepEqual(validMulti.value.roles, ['supervisor', 'auditor']);
    assert.deepEqual(validMulti.value.assignedAreaIds, ['area-line-a', 'area-qc-lab']);
  }

  // Empty roles array rejected
  const emptyRoles = validateAuthorizedUserInput({
    email: 'empty@company.vn',
    displayName: 'Empty',
    department: 'Lab',
    role: 'viewer',
    roles: [],
    status: 'active',
    note: '',
  });
  assert.equal(emptyRoles.ok, false);

  // Roles without auditor clear assignedAreaIds automatically
  const supOnly = validateAuthorizedUserInput({
    email: 'sup@company.vn',
    displayName: 'Supervisor',
    department: 'Lab QA',
    role: 'supervisor',
    roles: ['supervisor', 'viewer'],
    status: 'active',
    note: '',
    assignedAreaIds: ['area-line-a'],
  });
  assert.equal(supOnly.ok, true);
  if (supOnly.ok) {
    assert.equal(supOnly.value.role, 'supervisor');
    assert.deepEqual(supOnly.value.roles, ['supervisor', 'viewer']);
    assert.deepEqual(supOnly.value.assignedAreaIds, []);
  }

  // Too many assigned areas rejected
  const tooManyAreas = validateAuthorizedUserInput({
    email: 'ok@company.vn',
    displayName: 'A',
    department: 'Lab',
    role: 'auditor',
    roles: ['auditor'],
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
    role: 'supervisor',
    roles: ['supervisor'],
    status: 'active',
    note: '',
  });
  assert.equal(demoteOwner.ok, false);

  // Owner keeping admin + adding supervisor is allowed
  const ownerWithSup = validateAuthorizedUserInput({
    email: BOOTSTRAPPED_ADMIN_EMAIL,
    displayName: 'Owner',
    department: 'Admin',
    role: 'admin',
    roles: ['admin', 'supervisor'],
    status: 'active',
    note: '',
  });
  assert.equal(ownerWithSup.ok, true);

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
  assert.match(ROLE_META.auditor.description, /phạm vi khu vực được phân công/i);
  assert.match(ROLE_META.supervisor.description, /Giám sát/i);
});

test('validateAccessRequestInput enforces required fields and maxLength bounds', () => {
  const ok = validateAccessRequestInput({
    displayName: 'Phạm Văn C',
    department: 'Lab Hóa',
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

test('proposal (Kiến nghị) RBAC allows any active user to create while restricting management to Admin and Supervisor', () => {
  assert.equal(canCreateProposal(['admin']), true);
  assert.equal(canCreateProposal(['supervisor']), true);
  assert.equal(canCreateProposal(['auditor']), true);
  assert.equal(canCreateProposal(['viewer']), true);
  assert.equal(canCreateProposal([]), false);

  assert.equal(canAccessProposals(['admin']), true);
  assert.equal(canAccessProposals(['supervisor']), true);
  assert.equal(canAccessProposals(['auditor']), false);
  assert.equal(canAccessProposals(['viewer']), false);
});
