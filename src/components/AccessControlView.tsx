import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Pencil,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  X,
} from 'lucide-react';
import type { Area } from '../types/fiveS';
import { sortAreasByCode } from '../utils/fiveSLogic';
import {
  ALL_ROLES,
  BOOTSTRAPPED_ADMIN_EMAIL,
  REQUEST_STATUS_LABELS,
  ROLE_META,
  STATUS_LABELS,
  formatRolesLabel,
  getPrimaryRole,
  isBootstrappedAdminEmail,
  normalizeRoles,
  validateAuthorizedUserInput,
  type AccessRequestRecord,
  type AccessStatus,
  type AuthorizedUserInput,
  type AuthorizedUserRecord,
  type RequestStatus,
  type UserRole,
} from '../utils/rbacLogic';

interface AccessControlViewProps {
  currentUserEmail: string;
  areas: Area[];
  authorizedUsers: AuthorizedUserRecord[];
  accessRequests: AccessRequestRecord[];
  loading: boolean;
  isPreviewMode: boolean;
  onSaveUser: (input: AuthorizedUserInput) => Promise<void>;
  onUpdateUser: (
    email: string,
    updates: Pick<
      AuthorizedUserInput,
      'displayName' | 'department' | 'role' | 'roles' | 'status' | 'note' | 'assignedAreaIds'
    >,
  ) => Promise<void>;
  onDeleteUser: (email: string) => Promise<void>;
  onReviewRequest: (
    request: AccessRequestRecord,
    decision: Exclude<RequestStatus, 'pending'>,
    roles: UserRole[],
    assignedAreaIds: string[],
  ) => Promise<void>;
  onDeleteRequest: (requestId: string) => Promise<void>;
}

const EMPTY_FORM: AuthorizedUserInput & { roles: UserRole[] } = {
  email: '',
  displayName: '',
  department: '',
  role: 'auditor',
  roles: ['auditor'],
  status: 'active',
  note: '',
  assignedAreaIds: [],
};

const ROLE_TAG_CLASSES: Record<UserRole, string> = {
  admin: 'border-teal-200 bg-teal-50 text-teal-800',
  supervisor: 'border-indigo-200 bg-indigo-50 text-indigo-800',
  auditor: 'border-sky-200 bg-sky-50 text-sky-800',
  viewer: 'border-slate-200 bg-slate-100 text-slate-700',
};

function formatDateVi(iso?: string): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AccessControlView({
  currentUserEmail,
  areas,
  authorizedUsers,
  accessRequests,
  loading,
  isPreviewMode,
  onSaveUser,
  onUpdateUser,
  onDeleteUser,
  onReviewRequest,
  onDeleteRequest,
}: AccessControlViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'multi' | UserRole>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | AccessStatus>('all');
  const [requestRoleChoices, setRequestRoleChoices] = useState<Record<string, UserRole[]>>({});
  const [requestAreaChoices, setRequestAreaChoices] = useState<Record<string, string[]>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [confirmDeleteEmail, setConfirmDeleteEmail] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Modal state for Grant / Edit user
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEmail, setEditingEmail] = useState<string | null>(null);
  const [formState, setFormState] = useState<AuthorizedUserInput & { roles: UserRole[] }>(
    EMPTY_FORM,
  );
  const [formError, setFormError] = useState('');
  const [savingForm, setSavingForm] = useState(false);

  const sortedAreas = useMemo(() => sortAreasByCode(areas), [areas]);
  const areaById = useMemo(() => new Map(sortedAreas.map((a) => [a.id, a])), [sortedAreas]);

  useEffect(() => {
    if (!modalOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [modalOpen]);

  const stats = useMemo(() => {
    const activeCount = authorizedUsers.filter((u) => u.status === 'active').length;
    const multiRoleCount = authorizedUsers.filter(
      (u) => normalizeRoles(u.roles, u.role).length >= 2,
    ).length;
    const revokedCount = authorizedUsers.filter((u) => u.status === 'revoked').length;
    const pendingRequests = accessRequests.filter((r) => r.status === 'pending').length;
    return {
      total: authorizedUsers.length,
      activeCount,
      multiRoleCount,
      revokedCount,
      pendingRequests,
    };
  }, [authorizedUsers, accessRequests]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return authorizedUsers.filter((user) => {
      const userRoles = normalizeRoles(user.roles, user.role);
      if (roleFilter === 'multi') {
        if (userRoles.length < 2) return false;
      } else if (roleFilter !== 'all') {
        if (!userRoles.includes(roleFilter)) return false;
      }
      if (statusFilter !== 'all' && user.status !== statusFilter) return false;
      if (!q) return true;
      return (
        user.email.toLowerCase().includes(q) ||
        user.displayName.toLowerCase().includes(q) ||
        user.department.toLowerCase().includes(q) ||
        user.note.toLowerCase().includes(q) ||
        formatRolesLabel(userRoles, 'full').toLowerCase().includes(q)
      );
    });
  }, [authorizedUsers, searchQuery, roleFilter, statusFilter]);

  const pendingRequests = useMemo(
    () => accessRequests.filter((r) => r.status === 'pending'),
    [accessRequests],
  );
  const reviewedRequests = useMemo(
    () => accessRequests.filter((r) => r.status !== 'pending'),
    [accessRequests],
  );

  const openCreateModal = () => {
    setEditingEmail(null);
    setFormState(EMPTY_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (user: AuthorizedUserRecord) => {
    const userRoles = normalizeRoles(user.roles, user.role);
    setEditingEmail(user.email);
    setFormState({
      email: user.email,
      displayName: user.displayName,
      department: user.department,
      role: getPrimaryRole(userRoles),
      roles: userRoles,
      status: user.status,
      note: user.note,
      assignedAreaIds: user.assignedAreaIds ?? [],
    });
    setFormError('');
    setModalOpen(true);
  };

  const toggleFormRole = (targetRole: UserRole) => {
    setFormState((prev) => {
      const isOwner = isBootstrappedAdminEmail(prev.email);
      if (isOwner && targetRole === 'admin') return prev;
      const exists = prev.roles.includes(targetRole);
      const nextRoles = exists
        ? prev.roles.filter((r) => r !== targetRole)
        : ALL_ROLES.filter((r) => r === targetRole || prev.roles.includes(r));
      return {
        ...prev,
        roles: nextRoles,
        role: nextRoles.length > 0 ? getPrimaryRole(nextRoles) : prev.role,
      };
    });
  };

  const toggleRequestRole = (reqId: string, targetRole: UserRole) => {
    setRequestRoleChoices((prev) => {
      const current = prev[reqId] ?? ['auditor'];
      const exists = current.includes(targetRole);
      if (exists && current.length <= 1) {
        return prev;
      }
      const nextRoles = exists
        ? current.filter((r) => r !== targetRole)
        : ALL_ROLES.filter((r) => r === targetRole || current.includes(r));
      return {
        ...prev,
        [reqId]: nextRoles,
      };
    });
  };

  const toggleFormArea = (areaId: string) => {
    setFormState((prev) => {
      const current = prev.assignedAreaIds ?? [];
      const exists = current.includes(areaId);
      return {
        ...prev,
        assignedAreaIds: exists ? current.filter((id) => id !== areaId) : [...current, areaId],
      };
    });
  };

  const toggleRequestArea = (reqId: string, areaId: string) => {
    setRequestAreaChoices((prev) => {
      const current = prev[reqId] ?? [];
      const exists = current.includes(areaId);
      return {
        ...prev,
        [reqId]: exists ? current.filter((id) => id !== areaId) : [...current, areaId],
      };
    });
  };

  const handleSubmitForm = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    const validation = validateAuthorizedUserInput(formState);
    if (!validation.ok) {
      setFormError(validation.error);
      return;
    }

    setSavingForm(true);
    try {
      if (editingEmail) {
        await onUpdateUser(editingEmail, {
          displayName: validation.value.displayName,
          department: validation.value.department,
          role: validation.value.role,
          roles: validation.value.roles,
          status: validation.value.status,
          note: validation.value.note,
          assignedAreaIds: validation.value.assignedAreaIds,
        });
        setBanner({
          type: 'success',
          message: `Đã cập nhật phân quyền (${formatRolesLabel(validation.value.roles, 'short')}) cho ${validation.value.email}.`,
        });
      } else {
        await onSaveUser(validation.value);
        setBanner({
          type: 'success',
          message: `Đã cấp quyền (${formatRolesLabel(validation.value.roles, 'short')}) cho ${validation.value.email}.`,
        });
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? 'Không thể lưu phân quyền. Vui lòng kiểm tra kết nối và thử lại.'
          : 'Đã xảy ra lỗi khi lưu.',
      );
    } finally {
      setSavingForm(false);
    }
  };

  const handleToggleStatus = async (user: AuthorizedUserRecord) => {
    if (isBootstrappedAdminEmail(user.email)) return;
    const nextStatus: AccessStatus = user.status === 'active' ? 'revoked' : 'active';
    const userRoles = normalizeRoles(user.roles, user.role);
    setBusyKey(`status:${user.email}`);
    setBanner(null);
    try {
      await onUpdateUser(user.email, {
        displayName: user.displayName,
        department: user.department,
        role: getPrimaryRole(userRoles),
        roles: userRoles,
        status: nextStatus,
        note: user.note,
        assignedAreaIds: user.assignedAreaIds ?? [],
      });
      setBanner({
        type: 'success',
        message:
          nextStatus === 'revoked'
            ? `Đã thu hồi quyền đăng nhập của ${user.email}.`
            : `Đã kích hoạt lại quyền đăng nhập cho ${user.email}.`,
      });
    } catch {
      setBanner({ type: 'error', message: `Không thể cập nhật trạng thái cho ${user.email}.` });
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmDelete = async (email: string) => {
    if (isBootstrappedAdminEmail(email)) return;
    setBusyKey(`delete:${email}`);
    setBanner(null);
    try {
      await onDeleteUser(email);
      setConfirmDeleteEmail(null);
      setBanner({ type: 'success', message: `Đã xóa tài khoản ${email} khỏi danh sách cấp quyền.` });
    } catch {
      setBanner({ type: 'error', message: `Không thể xóa tài khoản ${email}.` });
    } finally {
      setBusyKey(null);
    }
  };

  const handleReview = async (
    req: AccessRequestRecord,
    decision: Exclude<RequestStatus, 'pending'>,
  ) => {
    const selectedRoles = normalizeRoles(requestRoleChoices[req.id], 'auditor');
    const selectedAreas = selectedRoles.includes('auditor')
      ? (requestAreaChoices[req.id] ?? [])
      : [];
    setBusyKey(`req:${req.id}`);
    setBanner(null);
    try {
      await onReviewRequest(req, decision, selectedRoles, selectedAreas);
      setBanner({
        type: 'success',
        message:
          decision === 'approved'
            ? `Đã phê duyệt và cấp quyền ${formatRolesLabel(selectedRoles, 'full')} cho ${req.email}.`
            : `Đã từ chối yêu cầu đăng nhập của ${req.email}.`,
      });
    } catch {
      setBanner({ type: 'error', message: `Không thể xử lý yêu cầu của ${req.email}.` });
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
            PHÂN QUYỀN ĐĂNG NHẬP · RBAC
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Quản lý quyền truy cập hệ thống
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Cấp quyền đăng nhập theo địa chỉ email Google hoặc email công ty (ví dụ:{' '}
            <span className="font-mono text-slate-800">vutha@case-smq.vn</span>), phân vai trò thao
            tác 5S và duyệt yêu cầu truy cập mới.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
        >
          <UserPlus className="h-4 w-4" />
          Cấp quyền tài khoản mới
        </button>
      </div>

      {isPreviewMode && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 flex items-start gap-2.5">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
          <span>
            Đang xem ở chế độ xem trước cục bộ. Đăng nhập bằng tài khoản quản trị để đồng bộ phân
            quyền trực tiếp với cơ sở dữ liệu Firestore.
          </span>
        </div>
      )}

      {banner && (
        <div
          role={banner.type === 'error' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            banner.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {banner.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-700" />
            )}
            <span className="truncate">{banner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            aria-label="Đóng thông báo"
            className="p-1 rounded-md hover:bg-black/5 shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Tổng tài khoản cấp quyền</p>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {stats.total}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Đang hoạt động</p>
          <p className="mt-2 font-mono text-2xl font-bold text-teal-700 tabular-nums">
            {stats.activeCount}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Phân quyền đa vai trò (≥ 2)</p>
          <p className="mt-2 font-mono text-2xl font-bold text-indigo-700 tabular-nums">
            {stats.multiRoleCount}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Yêu cầu chờ duyệt</p>
          <p className="mt-2 font-mono text-2xl font-bold text-amber-700 tabular-nums">
            {stats.pendingRequests}
          </p>
        </div>
      </div>

      {/* Pending Access Requests Queue */}
      {pendingRequests.length > 0 && (
        <section className="rounded-xl border border-amber-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between gap-4 border-b border-amber-100 bg-amber-50/70 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-amber-700" />
              <h2 className="text-sm font-bold text-slate-900">
                Yêu cầu cấp quyền đang chờ duyệt ({pendingRequests.length})
              </h2>
            </div>
            <span className="text-xs text-slate-600 hidden sm:inline">
              Có thể tích chọn 1 hoặc nhiều vai trò trước khi nhấn Phê duyệt
            </span>
          </div>

          <div className="divide-y divide-slate-200">
            {pendingRequests.map((req) => {
              const selectedRoles = requestRoleChoices[req.id] ?? ['auditor'];
              const selectedReqAreas = requestAreaChoices[req.id] ?? [];
              const isBusy = busyKey === `req:${req.id}`;
              return (
                <div key={req.id} className="p-4 sm:px-5 space-y-3">
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                        <span className="font-semibold text-sm text-slate-900">
                          {req.displayName}
                        </span>
                        <span className="font-mono text-xs text-slate-600 break-all">
                          {req.email}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">
                        Lab: <span className="font-medium text-slate-800">{req.department}</span>
                        {req.reason ? ` · Lý do: ${req.reason}` : ''}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Gửi lúc: {formatDateVi(req.updatedAt || req.createdAt)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleReview(req, 'approved')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60 transition-colors whitespace-nowrap"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Phê duyệt ({selectedRoles.length} vai trò)
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleReview(req, 'rejected')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 disabled:opacity-60 transition-colors whitespace-nowrap"
                      >
                        <X className="h-3.5 w-3.5" />
                        Từ chối
                      </button>
                    </div>
                  </div>

                  {/* Multi-role checkboxes for pending request */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-slate-600 mr-1">Vai trò cấp:</span>
                    {ALL_ROLES.map((roleKey) => {
                      const checked = selectedRoles.includes(roleKey);
                      const isOnlySelected = checked && selectedRoles.length === 1;
                      return (
                        <label
                          key={roleKey}
                          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs cursor-pointer transition-colors ${
                            checked
                              ? ROLE_TAG_CLASSES[roleKey] + ' font-semibold'
                              : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={isBusy || isOnlySelected}
                            onChange={() => toggleRequestRole(req.id, roleKey)}
                            className="h-3.5 w-3.5 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                          />
                          <span>{ROLE_META[roleKey].label}</span>
                        </label>
                      );
                    })}
                  </div>

                  {selectedRoles.includes('auditor') && sortedAreas.length > 0 && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-700">
                          Phạm vi khu vực phân công ({selectedReqAreas.length}/{sortedAreas.length})
                        </span>
                        <div className="flex items-center gap-2 text-[11px]">
                          <button
                            type="button"
                            onClick={() =>
                              setRequestAreaChoices((prev) => ({
                                ...prev,
                                [req.id]: sortedAreas.map((a) => a.id),
                              }))
                            }
                            className="font-medium text-teal-700 hover:text-teal-900"
                          >
                            Chọn tất cả
                          </button>
                          <span className="text-slate-300">·</span>
                          <button
                            type="button"
                            onClick={() =>
                              setRequestAreaChoices((prev) => ({ ...prev, [req.id]: [] }))
                            }
                            className="font-medium text-slate-500 hover:text-slate-800"
                          >
                            Bỏ chọn
                          </button>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {sortedAreas.map((area) => {
                          const checked = selectedReqAreas.includes(area.id);
                          return (
                            <label
                              key={area.id}
                              className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] cursor-pointer transition-colors ${
                                checked
                                  ? 'border-teal-700 bg-teal-50 text-teal-900 font-semibold'
                                  : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleRequestArea(req.id, area.id)}
                                className="h-3.5 w-3.5 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                              />
                              <span className="font-mono">{area.code}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Authorized Users Table */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="p-4 sm:px-5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm theo email, họ tên, Lab, vai trò..."
              className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Lọc theo vai trò"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'all' | 'multi' | UserRole)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-teal-700 focus:outline-none"
            >
              <option value="all">Tất cả vai trò</option>
              <option value="multi">Từ 2 vai trò trở lên ({stats.multiRoleCount})</option>
              <option value="admin">Quản trị viên</option>
              <option value="supervisor">Giám sát</option>
              <option value="auditor">Nhân sự thực hiện 5S</option>
              <option value="viewer">Chỉ xem báo cáo</option>
            </select>

            <select
              aria-label="Lọc theo trạng thái"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | AccessStatus)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-teal-700 focus:outline-none"
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="active">Đang hoạt động</option>
              <option value="revoked">Đã thu hồi</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 pl-5 pr-3">Tài khoản &amp; Họ tên</th>
                <th className="py-3 px-3">Lab</th>
                <th className="py-3 px-3">Vai trò</th>
                <th className="py-3 px-3">Trạng thái</th>
                <th className="py-3 px-3">Phạm vi khu vực / Ghi chú</th>
                <th className="py-3 pl-3 pr-5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                    Đang tải danh sách tài khoản được cấp quyền...
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                    Không tìm thấy tài khoản nào phù hợp với bộ lọc hiện tại.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((user) => {
                  const isOwner = isBootstrappedAdminEmail(user.email);
                  const isCurrentUser =
                    user.email.toLowerCase() === currentUserEmail.toLowerCase();
                  const userRoles = normalizeRoles(user.roles, user.role);
                  const hasAdminRole = userRoles.includes('admin');
                  const hasSupervisorRole = userRoles.includes('supervisor');
                  const hasAuditorRole = userRoles.includes('auditor');
                  const isBusy =
                    busyKey === `status:${user.email}` ||
                    busyKey === `delete:${user.email}`;

                  return (
                    <tr key={user.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 pl-5 pr-3 align-middle min-w-[260px]">
                        <div className="font-semibold text-slate-900 flex items-center gap-2 whitespace-nowrap">
                          <span>{user.displayName}</span>
                          {isOwner && (
                            <span
                              title="Tài khoản quản trị gốc được bảo vệ"
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700"
                            >
                              <ShieldCheck className="h-3.5 w-3.5" />
                              Gốc
                            </span>
                          )}
                          {isCurrentUser && !isOwner && (
                            <span className="text-[11px] font-medium text-slate-400">(Bạn)</span>
                          )}
                        </div>
                        <div className="font-mono text-xs text-slate-500 mt-0.5 whitespace-nowrap">
                          {user.email}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 align-middle text-slate-700">
                        {user.department || '—'}
                      </td>

                      <td className="py-3.5 px-3 align-middle min-w-[200px]">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {userRoles.map((r) => (
                            <span
                              key={r}
                              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${ROLE_TAG_CLASSES[r]}`}
                            >
                              {ROLE_META[r].shortLabel}
                            </span>
                          ))}
                        </div>
                        {!isOwner && (
                          <button
                            type="button"
                            onClick={() => openEditModal(user)}
                            className="mt-1 text-[11px] font-medium text-teal-700 hover:text-teal-900 hover:underline"
                          >
                            {userRoles.length >= 2
                              ? `Đang giữ ${userRoles.length} vai trò · Chỉnh sửa`
                              : '+ Thêm / đổi vai trò'}
                          </button>
                        )}
                      </td>

                      <td className="py-3.5 px-3 align-middle whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                            user.status === 'active' ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              user.status === 'active' ? 'bg-emerald-600' : 'bg-rose-600'
                            }`}
                          />
                          {STATUS_LABELS[user.status]}
                        </span>
                      </td>

                      <td className="py-3.5 px-3 align-middle text-xs text-slate-600 max-w-[260px]">
                        {hasAdminRole ? (
                          <div className="font-medium text-teal-800">Toàn bộ khu vực (Quản trị)</div>
                        ) : hasSupervisorRole ? (
                          <div className="space-y-1">
                            <div className="font-medium text-indigo-800">
                              Toàn bộ khu vực (Giám sát)
                            </div>
                            {hasAuditorRole && (user.assignedAreaIds?.length ?? 0) > 0 && (
                              <div className="flex flex-wrap items-center gap-1">
                                <span className="text-[11px] text-slate-500">Thực hiện:</span>
                                {user.assignedAreaIds.slice(0, 3).map((areaId) => (
                                  <span
                                    key={areaId}
                                    className="inline-block rounded bg-sky-50 border border-sky-200 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-800"
                                  >
                                    {areaById.get(areaId)?.code ?? areaId}
                                  </span>
                                ))}
                                {user.assignedAreaIds.length > 3 && (
                                  <span className="text-[10px] font-medium text-slate-500">
                                    +{user.assignedAreaIds.length - 3}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        ) : !hasAuditorRole ? (
                          <div className="text-slate-500">Chỉ xem toàn bộ</div>
                        ) : (user.assignedAreaIds?.length ?? 0) > 0 ? (
                          <div className="flex flex-wrap items-center gap-1">
                            {user.assignedAreaIds.slice(0, 4).map((areaId) => (
                              <span
                                key={areaId}
                                className="inline-block rounded bg-teal-50 border border-teal-200 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-teal-800"
                              >
                                {areaById.get(areaId)?.code ?? areaId}
                              </span>
                            ))}
                            {user.assignedAreaIds.length > 4 && (
                              <span className="text-[11px] font-medium text-slate-500">
                                +{user.assignedAreaIds.length - 4} khu vực
                              </span>
                            )}
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openEditModal(user)}
                            className="text-amber-700 font-medium hover:underline text-left"
                          >
                            Chưa phân công khu vực (Nhấn để chọn)
                          </button>
                        )}
                        {user.note && (
                          <div className="text-[11px] text-slate-500 truncate mt-0.5" title={user.note}>
                            {user.note}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 pl-3 pr-5 align-middle text-right whitespace-nowrap">
                        {confirmDeleteEmail === user.email ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleConfirmDelete(user.email)}
                              className="rounded-md bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700 transition-colors"
                            >
                              Xác nhận xóa
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteEmail(null)}
                              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                            >
                              Hủy
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(user)}
                              title="Chỉnh sửa thông tin"
                              className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Sửa
                            </button>

                            {!isOwner && (
                              <>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleToggleStatus(user)}
                                  title={
                                    user.status === 'active'
                                      ? 'Thu hồi quyền đăng nhập'
                                      : 'Kích hoạt lại quyền đăng nhập'
                                  }
                                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                                    user.status === 'active'
                                      ? 'text-amber-700 hover:bg-amber-50'
                                      : 'text-emerald-700 hover:bg-emerald-50'
                                  }`}
                                >
                                  {user.status === 'active' ? (
                                    <>
                                      <UserX className="h-3.5 w-3.5" />
                                      Thu hồi
                                    </>
                                  ) : (
                                    <>
                                      <UserCheck className="h-3.5 w-3.5" />
                                      Mở lại
                                    </>
                                  )}
                                </button>

                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setConfirmDeleteEmail(user.email)}
                                  title="Xóa khỏi danh sách"
                                  aria-label={`Xóa tài khoản ${user.email}`}
                                  className="inline-flex items-center rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700 transition-colors"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Role Reference & Reviewed Requests History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-bold text-slate-900">Ma trận phân quyền vai trò</h2>
          <p className="mt-1 text-xs text-slate-500 leading-relaxed">
            Một nhân sự có thể được phân quyền đồng thời <strong>từ 2 vai trò trở lên</strong> (các
            quyền được cộng gộp). Tài khoản gốc (
            <span className="font-mono">{BOOTSTRAPPED_ADMIN_EMAIL}</span>) luôn giữ toàn quyền
            quản trị.
          </p>
          <dl className="mt-4 space-y-3">
            {ALL_ROLES.map((roleKey) => (
              <div
                key={roleKey}
                className="rounded-lg border border-slate-200 bg-slate-50/70 p-3"
              >
                <dt className="flex items-center gap-2 text-xs font-bold text-slate-900">
                  <span
                    className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-semibold ${ROLE_TAG_CLASSES[roleKey]}`}
                  >
                    {ROLE_META[roleKey].shortLabel}
                  </span>
                  <span>{ROLE_META[roleKey].label}</span>
                </dt>
                <dd className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  {ROLE_META[roleKey].description}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="lg:col-span-7 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">
              Lịch sử yêu cầu đã xử lý ({reviewedRequests.length})
            </h2>
          </div>
          {reviewedRequests.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              Chưa có yêu cầu cấp quyền nào được xử lý trước đó.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {reviewedRequests.map((req) => (
                <div
                  key={req.id}
                  className="px-5 py-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 truncate">
                      {req.displayName}{' '}
                      <span className="font-mono font-normal text-slate-500">({req.email})</span>
                    </p>
                    <p className="text-slate-500 mt-0.5 truncate">
                      {req.department} · {formatDateVi(req.updatedAt || req.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`font-semibold ${
                        req.status === 'approved' ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {REQUEST_STATUS_LABELS[req.status]}
                    </span>
                    <button
                      type="button"
                      onClick={() => void onDeleteRequest(req.id)}
                      aria-label={`Xóa lịch sử yêu cầu của ${req.email}`}
                      className="p-1 rounded text-slate-400 hover:bg-rose-50 hover:text-rose-700 transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Grant / Edit User Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="grant-user-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
        >
          <div className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 shrink-0">
              <h2 id="grant-user-modal-title" className="text-base font-bold text-slate-900">
                {editingEmail ? 'Chỉnh sửa phân quyền tài khoản' : 'Cấp quyền đăng nhập mới'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Đóng hộp thoại"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="p-6 space-y-4 overflow-y-auto">
              <div>
                <label
                  htmlFor="access-email"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Địa chỉ Email (Google hoặc Email công ty) <span className="text-rose-600">*</span>
                </label>
                <input
                  id="access-email"
                  type="email"
                  required
                  disabled={Boolean(editingEmail)}
                  maxLength={120}
                  value={formState.email}
                  onChange={(e) => setFormState((prev) => ({ ...prev, email: e.target.value }))}
                  placeholder="vutha@case-smq.vn hoặc nhanvien@gmail.com"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                />
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                  Email Google dùng nút &ldquo;Sign in with Google&rdquo;; email công ty (ví dụ{' '}
                  <span className="font-mono text-slate-700">vutha@case-smq.vn</span>) đăng ký và
                  đăng nhập bằng mục Email &amp; Mật khẩu.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="access-name"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Họ và tên <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="access-name"
                    type="text"
                    required
                    maxLength={100}
                    value={formState.displayName}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, displayName: e.target.value }))
                    }
                    placeholder="Nguyễn Minh Tuấn"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="access-dept"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Lab
                  </label>
                  <input
                    id="access-dept"
                    type="text"
                    maxLength={100}
                    value={formState.department}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, department: e.target.value }))
                    }
                    placeholder="Lab Hóa / Lab Vi sinh"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                  />
                </div>
              </div>

              {/* Multi-role selection group */}
              <fieldset className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <legend className="text-xs font-semibold text-slate-700">
                    Vai trò phân quyền (chọn 1 hoặc nhiều vai trò){' '}
                    <span className="text-rose-600">*</span>
                  </legend>
                  <span
                    className={`text-[11px] font-semibold ${
                      formState.roles.length >= 2
                        ? 'text-indigo-700'
                        : formState.roles.length === 0
                          ? 'text-rose-600'
                          : 'text-slate-500'
                    }`}
                  >
                    {formState.roles.length >= 2
                      ? `Đa vai trò: ${formState.roles.length} vai trò`
                      : `Đã chọn ${formState.roles.length} vai trò`}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {ALL_ROLES.map((roleKey) => {
                    const checked = formState.roles.includes(roleKey);
                    const lockedOwnerAdmin =
                      isBootstrappedAdminEmail(formState.email) && roleKey === 'admin';
                    return (
                      <label
                        key={roleKey}
                        className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs cursor-pointer transition-colors ${
                          checked
                            ? ROLE_TAG_CLASSES[roleKey]
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                        } ${lockedOwnerAdmin ? 'opacity-80 cursor-not-allowed' : ''}`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={lockedOwnerAdmin}
                          onChange={() => toggleFormRole(roleKey)}
                          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600 shrink-0"
                        />
                        <span className="min-w-0">
                          <span className="block font-semibold text-slate-900">
                            {ROLE_META[roleKey].label}
                          </span>
                          <span className="mt-0.5 block text-[11px] leading-snug text-slate-600">
                            {roleKey === 'admin' && 'Toàn quyền hệ thống, DATA & phân quyền'}
                            {roleKey === 'supervisor' &&
                              'Giám sát, chấm & xác nhận nhân sự G2:L4 toàn bộ khu vực'}
                            {roleKey === 'auditor' &&
                              'Thực hiện chấm 5S & tải ảnh tại khu vực được gán'}
                            {roleKey === 'viewer' && 'Chỉ xem báo cáo & lịch sử lưu trữ'}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>

                {formState.roles.length >= 2 && (
                  <p className="text-[11px] text-indigo-800 bg-indigo-50/70 border border-indigo-200 rounded-lg px-2.5 py-1.5">
                    Nhân sự sẽ được hưởng <strong>toàn bộ quyền cộng gộp</strong> từ các vai trò:{' '}
                    <strong>{formatRolesLabel(formState.roles, 'full')}</strong>.
                  </p>
                )}
              </fieldset>

              <div>
                <label
                  htmlFor="access-status"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Trạng thái truy cập
                </label>
                <select
                  id="access-status"
                  disabled={isBootstrappedAdminEmail(formState.email)}
                  value={formState.status}
                  onChange={(e) =>
                    setFormState((prev) => ({ ...prev, status: e.target.value as AccessStatus }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100 focus:border-teal-700 focus:outline-none"
                >
                  <option value="active">Đang hoạt động</option>
                  <option value="revoked">Đã thu hồi</option>
                </select>
              </div>

              {formState.roles.includes('auditor') && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800">
                      Phạm vi khu vực 5S được phân công ({(formState.assignedAreaIds ?? []).length}/
                      {sortedAreas.length})
                    </span>
                    <div className="flex items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() =>
                          setFormState((prev) => ({
                            ...prev,
                            assignedAreaIds: sortedAreas.map((a) => a.id),
                          }))
                        }
                        className="font-medium text-teal-700 hover:text-teal-900"
                      >
                        Chọn tất cả
                      </button>
                      <span className="text-slate-300">·</span>
                      <button
                        type="button"
                        onClick={() =>
                          setFormState((prev) => ({ ...prev, assignedAreaIds: [] }))
                        }
                        className="font-medium text-slate-500 hover:text-slate-800"
                      >
                        Bỏ chọn
                      </button>
                    </div>
                  </div>

                  <p className="text-[11px] leading-relaxed text-slate-600">
                    {formState.roles.includes('admin') || formState.roles.includes('supervisor')
                      ? 'Tài khoản này đã có vai trò Quản trị hoặc Giám sát (quyền trên toàn bộ khu vực). Danh sách khu vực bên dưới ghi nhận phạm vi thực hiện 5S trực tiếp của nhân sự.'
                      : 'Nhân sự thực hiện 5S chỉ được chấm Phiếu theo dõi 5S (BHVS 002/1) và tải ảnh minh chứng tại các khu vực được tích chọn bên dưới; các mục còn lại chỉ xem.'}
                  </p>

                  {sortedAreas.length === 0 ? (
                    <p className="text-xs text-slate-500 py-2">
                      Chưa có khu vực nào trong danh mục DATA.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto pr-1">
                      {sortedAreas.map((area) => {
                        const checked = (formState.assignedAreaIds ?? []).includes(area.id);
                        return (
                          <label
                            key={area.id}
                            className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-xs cursor-pointer transition-colors ${
                              checked
                                ? 'border-teal-700 bg-teal-50/90 text-teal-950'
                                : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleFormArea(area.id)}
                              className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-teal-700 focus:ring-teal-600 shrink-0"
                            />
                            <span className="min-w-0 leading-snug">
                              <span className="font-mono font-semibold text-teal-800">
                                {area.code}
                              </span>{' '}
                              <span className="text-slate-700">{area.name}</span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  )}

                  {(formState.assignedAreaIds?.length ?? 0) === 0 &&
                    !formState.roles.includes('admin') &&
                    !formState.roles.includes('supervisor') && (
                      <p className="text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1.5">
                        Chưa chọn khu vực nào — tài khoản này sẽ ở chế độ chỉ xem cho đến khi được
                        phân công khu vực.
                      </p>
                    )}
                </div>
              )}

              <div>
                <label
                  htmlFor="access-note"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Ghi chú phân quyền
                </label>
                <textarea
                  id="access-note"
                  rows={2}
                  maxLength={300}
                  value={formState.note}
                  onChange={(e) => setFormState((prev) => ({ ...prev, note: e.target.value }))}
                  placeholder="Phạm vi khu vực phụ trách hoặc ghi chú quản trị..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20 resize-none"
                />
              </div>

              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="w-full sm:w-auto rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors text-center"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingForm}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  {savingForm
                    ? 'Đang lưu...'
                    : editingEmail
                      ? 'Lưu thay đổi'
                      : 'Cấp quyền ngay'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
