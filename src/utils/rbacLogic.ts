export type UserRole = 'admin' | 'supervisor' | 'auditor' | 'viewer';
export type AccessStatus = 'active' | 'revoked';
export type RequestStatus = 'pending' | 'approved' | 'rejected';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'pingpongduongso14@gmail.com';
export const MAX_ASSIGNED_AREAS = 50;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SAFE_AREA_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;

/** Canonical precedence order from highest privilege to lowest */
export const ALL_ROLES: readonly UserRole[] = ['admin', 'supervisor', 'auditor', 'viewer'];
const VALID_STATUSES: readonly AccessStatus[] = ['active', 'revoked'];

export interface AuthorizedUserRecord {
  id: string;
  email: string;
  displayName: string;
  department: string;
  /** Primary (highest-precedence) role, kept for backward compatibility */
  role: UserRole;
  /** All assigned roles (1 to 4 unique roles, sorted by canonical precedence) */
  roles: UserRole[];
  status: AccessStatus;
  note: string;
  assignedAreaIds: string[];
  grantedBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AccessRequestRecord {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  department: string;
  reason: string;
  status: RequestStatus;
  createdAt?: string;
  updatedAt?: string;
}

export interface EffectiveAccessResult {
  authorized: boolean;
  reason: 'ok' | 'unauthenticated' | 'unverified_email' | 'not_authorized' | 'revoked';
  /** Highest-precedence role among active roles (or null if unauthorized) */
  role: UserRole | null;
  /** Complete list of active roles held by this user */
  roles: UserRole[];
  isBootstrappedAdmin: boolean;
  displayName: string;
  department: string;
  assignedAreaIds: string[];
}

export const ROLE_META: Record<
  UserRole,
  { label: string; shortLabel: string; description: string }
> = {
  admin: {
    label: 'Quản trị viên',
    shortLabel: 'Quản trị',
    description:
      'Toàn quyền chấm điểm 5S, quản lý danh mục, sao lưu đám mây, đồng bộ Sheets và cấp quyền đăng nhập.',
  },
  supervisor: {
    label: 'Giám sát',
    shortLabel: 'Giám sát',
    description:
      'Giám sát, kiểm tra và xác nhận phiếu theo dõi 5S (BHVS 002/1), đánh giá & xác nhận Trưởng Labo cho ảnh minh chứng, cập nhật thông tin nhân sự kiểm tra/phê duyệt trên toàn bộ khu vực (không chỉnh sửa danh mục DATA hay phân quyền).',
  },
  auditor: {
    label: 'Nhân sự thực hiện 5S',
    shortLabel: 'Thực hiện 5S',
    description:
      'Được chấm điểm BHVS 002/1 và tải ảnh minh chứng (3 thể loại Trước/Sau 5S) trong phạm vi khu vực được phân công, gửi phản ánh và kiến nghị 5S mới; không thấy đánh giá Trưởng Labo và chỉ xem các mục còn lại.',
  },
  viewer: {
    label: 'Chỉ xem báo cáo',
    shortLabel: 'Chỉ xem',
    description:
      'Xem bảng điều khiển, phiếu 5S, ảnh minh chứng, lịch sử lưu trữ và gửi phản ánh, kiến nghị 5S mới (không xem nội dung phản ánh chung hay kiến nghị của người khác và đánh giá Trưởng Labo).',
  },
};

export const STATUS_LABELS: Record<AccessStatus, string> = {
  active: 'Đang hoạt động',
  revoked: 'Đã thu hồi',
};

export const REQUEST_STATUS_LABELS: Record<RequestStatus, string> = {
  pending: 'Chờ duyệt',
  approved: 'Đã cấp quyền',
  rejected: 'Từ chối',
};

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function emailToDocId(email: string): string {
  return normalizeEmail(email).replace(/[^a-z0-9_-]/g, '_');
}

export function isBootstrappedAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return normalizeEmail(email) === BOOTSTRAPPED_ADMIN_EMAIL;
}

export function isValidRole(value: unknown): value is UserRole {
  return typeof value === 'string' && (ALL_ROLES as readonly string[]).includes(value);
}

/**
 * Deduplicates and sorts roles in canonical precedence order (admin > supervisor > auditor > viewer).
 * Falls back to [fallbackRole] (or ['viewer']) if input contains no valid roles.
 */
export function normalizeRoles(
  rolesInput?: readonly unknown[] | null,
  fallbackRole?: unknown,
): UserRole[] {
  const validSet = new Set<UserRole>();
  if (Array.isArray(rolesInput)) {
    for (const item of rolesInput) {
      if (isValidRole(item)) {
        validSet.add(item);
      }
    }
  }
  if (validSet.size === 0 && isValidRole(fallbackRole)) {
    validSet.add(fallbackRole);
  }
  if (validSet.size === 0) {
    validSet.add('viewer');
  }
  return ALL_ROLES.filter((r) => validSet.has(r));
}

export function getPrimaryRole(roles: readonly UserRole[]): UserRole {
  for (const r of ALL_ROLES) {
    if (roles.includes(r)) return r;
  }
  return 'viewer';
}

export function formatRolesLabel(
  roles: readonly UserRole[] | null | undefined,
  variant: 'full' | 'short' = 'full',
): string {
  if (!roles || roles.length === 0) return 'Chưa phân quyền';
  return normalizeRoles(roles)
    .map((r) => (variant === 'short' ? ROLE_META[r].shortLabel : ROLE_META[r].label))
    .join(' + ');
}

export function sanitizeAssignedAreaIds(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of input) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!SAFE_AREA_ID_PATTERN.test(trimmed)) continue;
    if (seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
    if (result.length >= MAX_ASSIGNED_AREAS) break;
  }
  return result;
}

type RoleInput = UserRole | readonly UserRole[] | null | undefined;

function toRoleList(roleOrRoles: RoleInput): UserRole[] {
  if (!roleOrRoles) return [];
  if (typeof roleOrRoles === 'string') {
    return isValidRole(roleOrRoles) ? [roleOrRoles] : [];
  }
  return Array.isArray(roleOrRoles) ? roleOrRoles.filter(isValidRole) : [];
}

export function hasRole(roleOrRoles: RoleInput, target: UserRole): boolean {
  return toRoleList(roleOrRoles).includes(target);
}

export function canEditFiveS(roleOrRoles: RoleInput): boolean {
  const list = toRoleList(roleOrRoles);
  return list.includes('admin') || list.includes('supervisor') || list.includes('auditor');
}

export function canManageAccess(roleOrRoles: RoleInput): boolean {
  return hasRole(roleOrRoles, 'admin');
}

/**
 * Only administrators may modify catalog areas/items, cloud backups/imports/resets,
 * or Google Sheets sync operations.
 */
export function canManageCatalog(roleOrRoles: RoleInput): boolean {
  return hasRole(roleOrRoles, 'admin');
}

/**
 * Administrators and Supervisors (Giám sát) may update BHVS 002/1 personnel
 * verification/sign-off metadata (G2:L4) across all areas.
 */
export function canVerifyPersonnel(roleOrRoles: RoleInput): boolean {
  const list = toRoleList(roleOrRoles);
  return list.includes('admin') || list.includes('supervisor');
}

/**
 * Only Administrators (Quản trị viên) and Supervisors (Giám sát) can view,
 * filter, update, and manage submitted 5S Feedback / Incident Reports (Phản ánh).
 */
export function canAccessFeedback(roleOrRoles: RoleInput): boolean {
  const list = toRoleList(roleOrRoles);
  return list.includes('admin') || list.includes('supervisor');
}

/**
 * Alias for clarity: only Admin and Supervisor can read/view submitted feedback contents.
 */
export function canViewFeedbackContent(roleOrRoles: RoleInput): boolean {
  return canAccessFeedback(roleOrRoles);
}

/**
 * Every active authorized account (Admin, Supervisor, Auditor, Viewer)
 * can submit a new 5S Feedback report (Phản ánh).
 */
export function canCreateFeedback(roleOrRoles: RoleInput): boolean {
  return toRoleList(roleOrRoles).length > 0;
}

/**
 * Only Administrators and Supervisors (Giám sát) can view all submitted
 * team proposals (Kiến nghị) and update review statuses or notes.
 */
export function canAccessProposals(roleOrRoles: RoleInput): boolean {
  const list = toRoleList(roleOrRoles);
  return list.includes('admin') || list.includes('supervisor');
}

/**
 * Every active authorized account (Admin, Supervisor, Auditor, Viewer)
 * can submit a new 5S proposal (Kiến nghị) and email it to the Department Head.
 */
export function canCreateProposal(roleOrRoles: RoleInput): boolean {
  return toRoleList(roleOrRoles).length > 0;
}

/**
 * Admins and Supervisors (Giám sát) may operate on any 5S sheet;
 * Auditors (Nhân sự thực hiện 5S) without admin/supervisor may ONLY operate
 * on areas explicitly included in their assignedAreaIds; viewers are read-only.
 */
export function canOperateAreaFiveS(
  roleOrRoles: RoleInput,
  assignedAreaIds: readonly string[] | null | undefined,
  areaId: string | null | undefined,
): boolean {
  if (!areaId) return false;
  const list = toRoleList(roleOrRoles);
  if (list.includes('admin') || list.includes('supervisor')) return true;
  if (list.includes('auditor')) {
    return Array.isArray(assignedAreaIds) && assignedAreaIds.includes(areaId);
  }
  return false;
}

export function canUploadAreaEvidence(
  roleOrRoles: RoleInput,
  assignedAreaIds: readonly string[] | null | undefined,
  areaId: string | null | undefined,
): boolean {
  return canOperateAreaFiveS(roleOrRoles, assignedAreaIds, areaId);
}

/**
 * Only Administrators (Quản trị viên) and Supervisors (Giám sát) can view,
 * enter, and edit Trưởng Labo confirmation (confirmer) and evaluation notes
 * on 5S Evidence. Auditors and Viewers must never see this content.
 */
export function canEvaluateEvidence(roleOrRoles: RoleInput): boolean {
  const list = toRoleList(roleOrRoles);
  return list.includes('admin') || list.includes('supervisor');
}

/**
 * Returns true when the user has scoped auditor access without system-wide
 * admin or supervisor privileges (meaning their edit scope is restricted to assignedAreaIds).
 */
export function isScopedAuditorOnly(roleOrRoles: RoleInput): boolean {
  const list = toRoleList(roleOrRoles);
  return list.includes('auditor') && !list.includes('admin') && !list.includes('supervisor');
}

export function resolveEffectiveAccess(
  email: string | null | undefined,
  emailVerified: boolean,
  docData:
    | (Pick<AuthorizedUserRecord, 'role' | 'status' | 'displayName' | 'department'> & {
        roles?: UserRole[];
        assignedAreaIds?: string[];
      })
    | null,
  fallbackName = '',
): EffectiveAccessResult {
  if (!email || !email.trim()) {
    return {
      authorized: false,
      reason: 'unauthenticated',
      role: null,
      roles: [],
      isBootstrappedAdmin: false,
      displayName: '',
      department: '',
      assignedAreaIds: [],
    };
  }

  if (!emailVerified) {
    return {
      authorized: false,
      reason: 'unverified_email',
      role: null,
      roles: [],
      isBootstrappedAdmin: false,
      displayName: fallbackName,
      department: '',
      assignedAreaIds: [],
    };
  }

  if (isBootstrappedAdminEmail(email)) {
    const ownerRoles = normalizeRoles(
      docData?.roles ? ['admin', ...docData.roles] : ['admin'],
      'admin',
    );
    return {
      authorized: true,
      reason: 'ok',
      role: 'admin',
      roles: ownerRoles,
      isBootstrappedAdmin: true,
      displayName: docData?.displayName || fallbackName || 'Quản trị hệ thống',
      department: docData?.department || 'Ban Quản lý 5S',
      assignedAreaIds: ownerRoles.includes('auditor')
        ? sanitizeAssignedAreaIds(docData?.assignedAreaIds)
        : [],
    };
  }

  if (!docData) {
    return {
      authorized: false,
      reason: 'not_authorized',
      role: null,
      roles: [],
      isBootstrappedAdmin: false,
      displayName: fallbackName,
      department: '',
      assignedAreaIds: [],
    };
  }

  if (docData.status !== 'active') {
    return {
      authorized: false,
      reason: 'revoked',
      role: null,
      roles: [],
      isBootstrappedAdmin: false,
      displayName: docData.displayName || fallbackName,
      department: docData.department || '',
      assignedAreaIds: [],
    };
  }

  const effectiveRoles = normalizeRoles(docData.roles, docData.role);
  const primaryRole = getPrimaryRole(effectiveRoles);

  return {
    authorized: true,
    reason: 'ok',
    role: primaryRole,
    roles: effectiveRoles,
    isBootstrappedAdmin: false,
    displayName: docData.displayName || fallbackName,
    department: docData.department || '',
    assignedAreaIds: effectiveRoles.includes('auditor')
      ? sanitizeAssignedAreaIds(docData.assignedAreaIds)
      : [],
  };
}

export interface AuthorizedUserInput {
  email: string;
  displayName: string;
  department: string;
  role: UserRole;
  roles?: UserRole[];
  status: AccessStatus;
  note: string;
  assignedAreaIds?: string[];
}

export function validateAuthorizedUserInput(
  input: AuthorizedUserInput,
):
  | {
      ok: true;
      value: AuthorizedUserInput & { role: UserRole; roles: UserRole[]; assignedAreaIds: string[] };
    }
  | { ok: false; error: string } {
  const email = normalizeEmail(input.email);
  const displayName = input.displayName.trim();
  const department = input.department.trim();
  const note = input.note.trim();

  if (email.length < 5 || email.length > 120 || !EMAIL_PATTERN.test(email)) {
    return { ok: false, error: 'Địa chỉ email không hợp lệ (5–120 ký tự).' };
  }
  if (displayName.length < 1 || displayName.length > 100) {
    return { ok: false, error: 'Họ và tên phải có từ 1 đến 100 ký tự.' };
  }
  if (department.length > 100) {
    return { ok: false, error: 'Tên Lab / bộ phận tối đa 100 ký tự.' };
  }

  // Validate roles array if provided; otherwise validate single role
  let normalizedRoles: UserRole[];
  if (Array.isArray(input.roles)) {
    if (input.roles.length === 0) {
      return { ok: false, error: 'Vui lòng chọn ít nhất 1 vai trò phân quyền.' };
    }
    if (!input.roles.every((r) => isValidRole(r))) {
      return { ok: false, error: 'Danh sách vai trò phân quyền chứa giá trị không hợp lệ.' };
    }
    normalizedRoles = normalizeRoles(input.roles);
  } else {
    if (!isValidRole(input.role)) {
      return { ok: false, error: 'Vai trò phân quyền không hợp lệ.' };
    }
    normalizedRoles = [input.role];
  }

  const primaryRole = getPrimaryRole(normalizedRoles);

  if (!VALID_STATUSES.includes(input.status)) {
    return { ok: false, error: 'Trạng thái truy cập không hợp lệ.' };
  }
  if (note.length > 300) {
    return { ok: false, error: 'Ghi chú tối đa 300 ký tự.' };
  }
  if (Array.isArray(input.assignedAreaIds) && input.assignedAreaIds.length > MAX_ASSIGNED_AREAS) {
    return { ok: false, error: `Tối đa ${MAX_ASSIGNED_AREAS} khu vực được phân công.` };
  }
  if (
    isBootstrappedAdminEmail(email) &&
    (!normalizedRoles.includes('admin') || input.status !== 'active')
  ) {
    return {
      ok: false,
      error: 'Không thể hạ quyền hoặc thu hồi tài khoản quản trị viên gốc của hệ thống.',
    };
  }

  const assignedAreaIds = normalizedRoles.includes('auditor')
    ? sanitizeAssignedAreaIds(input.assignedAreaIds)
    : [];

  return {
    ok: true,
    value: {
      email,
      displayName,
      department,
      role: primaryRole,
      roles: normalizedRoles,
      status: input.status,
      note,
      assignedAreaIds,
    },
  };
}

export interface AccessRequestInput {
  displayName: string;
  department: string;
  reason: string;
}

export function validateAccessRequestInput(
  input: AccessRequestInput,
): { ok: true; value: AccessRequestInput } | { ok: false; error: string } {
  const displayName = input.displayName.trim();
  const department = input.department.trim();
  const reason = input.reason.trim();

  if (displayName.length < 1 || displayName.length > 100) {
    return { ok: false, error: 'Vui lòng nhập họ và tên (1–100 ký tự).' };
  }
  if (department.length < 1 || department.length > 100) {
    return { ok: false, error: 'Vui lòng nhập tên Lab hoặc bộ phận (1–100 ký tự).' };
  }
  if (reason.length > 300) {
    return { ok: false, error: 'Lý do đăng ký tối đa 300 ký tự.' };
  }

  return {
    ok: true,
    value: { displayName, department, reason },
  };
}
