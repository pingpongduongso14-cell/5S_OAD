export type UserRole = 'admin' | 'auditor' | 'viewer';
export type AccessStatus = 'active' | 'revoked';
export type RequestStatus = 'pending' | 'approved' | 'rejected';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'pingpongduongso14@gmail.com';
export const MAX_ASSIGNED_AREAS = 50;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SAFE_AREA_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
const VALID_ROLES: readonly UserRole[] = ['admin', 'auditor', 'viewer'];
const VALID_STATUSES: readonly AccessStatus[] = ['active', 'revoked'];

export interface AuthorizedUserRecord {
  id: string;
  email: string;
  displayName: string;
  department: string;
  role: UserRole;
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
  role: UserRole | null;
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
  auditor: {
    label: 'Nhân sự thực hiện 5S',
    shortLabel: 'Thực hiện 5S',
    description:
      'Chỉ được thao tác trên Phiếu theo dõi 5S thuộc phạm vi được phân công và tải ảnh minh chứng; chỉ xem các mục còn lại (không chỉnh sửa).',
  },
  viewer: {
    label: 'Chỉ xem báo cáo',
    shortLabel: 'Chỉ xem',
    description:
      'Chỉ xem bảng điều khiển, phiếu 5S, ảnh minh chứng và lịch sử lưu trữ (không chỉnh sửa).',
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

export function canEditFiveS(role: UserRole | null): boolean {
  return role === 'admin' || role === 'auditor';
}

export function canManageAccess(role: UserRole | null): boolean {
  return role === 'admin';
}

/**
 * Only administrators may modify catalog areas/items, personnel sign-off fields,
 * cloud backups/imports/resets, or Google Sheets sync operations.
 */
export function canManageCatalog(role: UserRole | null): boolean {
  return role === 'admin';
}

/**
 * Admins may operate on any 5S sheet; auditors (Nhân sự thực hiện 5S) may ONLY
 * operate on areas explicitly included in their assignedAreaIds; viewers are read-only.
 */
export function canOperateAreaFiveS(
  role: UserRole | null,
  assignedAreaIds: readonly string[] | null | undefined,
  areaId: string | null | undefined,
): boolean {
  if (!areaId) return false;
  if (role === 'admin') return true;
  if (role === 'auditor') {
    return Array.isArray(assignedAreaIds) && assignedAreaIds.includes(areaId);
  }
  return false;
}

export function canUploadAreaEvidence(
  role: UserRole | null,
  assignedAreaIds: readonly string[] | null | undefined,
  areaId: string | null | undefined,
): boolean {
  return canOperateAreaFiveS(role, assignedAreaIds, areaId);
}

export function resolveEffectiveAccess(
  email: string | null | undefined,
  emailVerified: boolean,
  docData:
    | (Pick<AuthorizedUserRecord, 'role' | 'status' | 'displayName' | 'department'> & {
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
      isBootstrappedAdmin: false,
      displayName: fallbackName,
      department: '',
      assignedAreaIds: [],
    };
  }

  if (isBootstrappedAdminEmail(email)) {
    return {
      authorized: true,
      reason: 'ok',
      role: 'admin',
      isBootstrappedAdmin: true,
      displayName: docData?.displayName || fallbackName || 'Quản trị hệ thống',
      department: docData?.department || 'Ban Quản lý 5S',
      assignedAreaIds: [],
    };
  }

  if (!docData) {
    return {
      authorized: false,
      reason: 'not_authorized',
      role: null,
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
      isBootstrappedAdmin: false,
      displayName: docData.displayName || fallbackName,
      department: docData.department || '',
      assignedAreaIds: [],
    };
  }

  const effectiveRole: UserRole = VALID_ROLES.includes(docData.role) ? docData.role : 'viewer';

  return {
    authorized: true,
    reason: 'ok',
    role: effectiveRole,
    isBootstrappedAdmin: false,
    displayName: docData.displayName || fallbackName,
    department: docData.department || '',
    assignedAreaIds:
      effectiveRole === 'auditor' ? sanitizeAssignedAreaIds(docData.assignedAreaIds) : [],
  };
}

export interface AuthorizedUserInput {
  email: string;
  displayName: string;
  department: string;
  role: UserRole;
  status: AccessStatus;
  note: string;
  assignedAreaIds?: string[];
}

export function validateAuthorizedUserInput(
  input: AuthorizedUserInput,
): { ok: true; value: AuthorizedUserInput & { assignedAreaIds: string[] } } | { ok: false; error: string } {
  const email = normalizeEmail(input.email);
  const displayName = input.displayName.trim();
  const department = input.department.trim();
  const note = input.note.trim();

  if (email.length < 5 || email.length > 120 || !EMAIL_PATTERN.test(email)) {
    return { ok: false, error: 'Địa chỉ email Google không hợp lệ (5–120 ký tự).' };
  }
  if (displayName.length < 1 || displayName.length > 100) {
    return { ok: false, error: 'Họ và tên phải có từ 1 đến 100 ký tự.' };
  }
  if (department.length > 100) {
    return { ok: false, error: 'Tên bộ phận tối đa 100 ký tự.' };
  }
  if (!VALID_ROLES.includes(input.role)) {
    return { ok: false, error: 'Vai trò phân quyền không hợp lệ.' };
  }
  if (!VALID_STATUSES.includes(input.status)) {
    return { ok: false, error: 'Trạng thái truy cập không hợp lệ.' };
  }
  if (note.length > 300) {
    return { ok: false, error: 'Ghi chú tối đa 300 ký tự.' };
  }
  if (Array.isArray(input.assignedAreaIds) && input.assignedAreaIds.length > MAX_ASSIGNED_AREAS) {
    return { ok: false, error: `Tối đa ${MAX_ASSIGNED_AREAS} khu vực được phân công.` };
  }
  if (isBootstrappedAdminEmail(email) && (input.role !== 'admin' || input.status !== 'active')) {
    return {
      ok: false,
      error: 'Không thể hạ quyền hoặc thu hồi tài khoản quản trị viên gốc của hệ thống.',
    };
  }

  const assignedAreaIds =
    input.role === 'auditor' ? sanitizeAssignedAreaIds(input.assignedAreaIds) : [];

  return {
    ok: true,
    value: {
      email,
      displayName,
      department,
      role: input.role,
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
    return { ok: false, error: 'Vui lòng nhập bộ phận hoặc xưởng làm việc (1–100 ký tự).' };
  }
  if (reason.length > 300) {
    return { ok: false, error: 'Lý do đăng ký tối đa 300 ký tự.' };
  }

  return {
    ok: true,
    value: { displayName, department, reason },
  };
}
