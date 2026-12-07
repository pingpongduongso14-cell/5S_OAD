import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Lock,
  LogOut,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { GoogleSignInButton } from './GoogleSignInButton';
import {
  REQUEST_STATUS_LABELS,
  ROLE_META,
  validateAccessRequestInput,
  type AccessRequestInput,
  type AccessRequestRecord,
  type EffectiveAccessResult,
} from '../utils/rbacLogic';

interface LoginGateProps {
  loading: boolean;
  userEmail: string | null;
  userDisplayName: string | null;
  accessResult: EffectiveAccessResult;
  ownRequest: AccessRequestRecord | null;
  isSigningIn: boolean;
  authError: string;
  onSignIn: () => void;
  onSignOut: () => void;
  onRecheckAccess: () => Promise<void>;
  onSubmitRequest: (input: AccessRequestInput) => Promise<void>;
}

export function LoginGate({
  loading,
  userEmail,
  userDisplayName,
  accessResult,
  ownRequest,
  isSigningIn,
  authError,
  onSignIn,
  onSignOut,
  onRecheckAccess,
  onSubmitRequest,
}: LoginGateProps) {
  const [displayName, setDisplayName] = useState(
    ownRequest?.displayName || userDisplayName || '',
  );
  const [department, setDepartment] = useState(ownRequest?.department || '');
  const [reason, setReason] = useState(ownRequest?.reason || '');
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [rechecking, setRechecking] = useState(false);

  const handleRequestSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');

    const validation = validateAccessRequestInput({
      displayName: displayName || userDisplayName || '',
      department,
      reason,
    });
    if (!validation.ok) {
      setFormError(validation.error);
      return;
    }

    setSubmitting(true);
    try {
      await onSubmitRequest(validation.value);
      setFormSuccess(
        'Đã gửi yêu cầu cấp quyền đăng nhập. Quản trị viên sẽ xem xét và phê duyệt tài khoản của bạn.',
      );
    } catch (err) {
      setFormError(
        err instanceof Error
          ? 'Không thể gửi yêu cầu lúc này. Vui lòng thử lại sau.'
          : 'Đã xảy ra lỗi khi gửi yêu cầu.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecheck = async () => {
    setRechecking(true);
    setFormError('');
    try {
      await onRecheckAccess();
    } finally {
      setRechecking(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-xs text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-teal-50 text-teal-700 border border-teal-200/70">
            <ClipboardCheck className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-bold tracking-tight text-slate-900">
            Hệ Thống Theo Dõi Vệ Sinh 5S
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Đang kiểm tra phiên đăng nhập và quyền truy cập...
          </p>
          <div className="mt-5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div className="h-full w-1/2 rounded-full bg-teal-700 transition-all" />
          </div>
        </div>
      </div>
    );
  }

  // Unauthenticated state
  if (accessResult.reason === 'unauthenticated') {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col justify-center px-4 py-10 sm:px-6">
        <div className="mx-auto w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          {/* Left editorial summary column */}
          <div className="order-last lg:order-first lg:col-span-6 bg-slate-900 text-white p-7 sm:p-10 flex flex-col justify-between gap-8">
            <div>
              <div className="inline-flex items-center gap-2.5 text-teal-300">
                <ClipboardCheck className="h-5 w-5" />
                <span className="font-mono text-xs font-semibold tracking-wider uppercase">
                  BHVS 002/1 · 5S
                </span>
              </div>
              <h1 className="mt-4 text-2xl sm:text-3xl font-bold tracking-tight text-white leading-tight">
                Hệ Thống Theo Dõi Vệ Sinh 5S
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">
                Quản lý chấm điểm vệ sinh định kỳ ngày, tuần, tháng theo khu vực, lưu ảnh minh
                chứng trước/sau 5S và đồng bộ trực tiếp với Google Sheets.
              </p>
            </div>

            <div className="space-y-3 border-t border-slate-800 pt-6">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Phân cấp quyền truy cập
              </p>
              <dl className="space-y-2.5 text-xs">
                {(['admin', 'auditor', 'viewer'] as const).map((roleKey) => (
                  <div key={roleKey} className="flex items-start gap-2.5">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-teal-400 mt-0.5" />
                    <div>
                      <dt className="font-semibold text-slate-100">{ROLE_META[roleKey].label}</dt>
                      <dd className="text-slate-400 mt-0.5 leading-relaxed">
                        {ROLE_META[roleKey].description}
                      </dd>
                    </div>
                  </div>
                ))}
              </dl>
            </div>
          </div>

          {/* Right sign-in card */}
          <div className="order-first lg:order-last lg:col-span-6 p-7 sm:p-10 flex flex-col justify-center">
            <div className="flex items-center gap-2 text-teal-700">
              <Lock className="h-4 w-4" />
              <span className="text-xs font-semibold uppercase tracking-wider">
                Xác thực quyền truy cập
              </span>
            </div>

            <h2 className="mt-3 text-xl font-bold tracking-tight text-slate-900">
              Đăng nhập hệ thống
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Sử dụng tài khoản Google đã được quản trị viên cấp quyền. Nếu chưa có quyền, bạn có
              thể gửi yêu cầu phê duyệt ngay sau khi đăng nhập.
            </p>

            {authError && (
              <div
                role="alert"
                className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-800"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{authError}</span>
              </div>
            )}

            <div className="mt-6">
              <GoogleSignInButton
                onClick={onSignIn}
                disabled={isSigningIn}
                label={isSigningIn ? 'Đang đăng nhập Google...' : 'Sign in with Google'}
              />
            </div>

            <p className="mt-6 text-xs leading-relaxed text-slate-500">
              Phiên đăng nhập xác thực danh tính qua Google và cấp quyền đồng bộ Google Sheets khi
              bạn thao tác xuất/nhập bảng tính.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // Signed in, but email not verified OR not authorized OR revoked
  const isRevoked = accessResult.reason === 'revoked';
  const isUnverified = accessResult.reason === 'unverified_email';
  const canSubmitNewRequest = !isUnverified && (!ownRequest || ownRequest.status === 'rejected');

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs">
        <div className="flex items-start gap-3.5">
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${
              isRevoked || isUnverified
                ? 'bg-rose-50 text-rose-700 border-rose-200'
                : 'bg-amber-50 text-amber-700 border-amber-200'
            }`}
          >
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-bold tracking-tight text-slate-900">
              {isUnverified
                ? 'Email Google chưa được xác minh'
                : isRevoked
                  ? 'Quyền đăng nhập đã bị thu hồi'
                  : 'Tài khoản chưa được cấp quyền đăng nhập'}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Tài khoản hiện tại:{' '}
              <span className="font-mono font-medium text-slate-900 break-all">
                {userEmail || 'Không xác định'}
              </span>
            </p>
          </div>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-slate-600">
          {isUnverified
            ? 'Hệ thống chỉ chấp nhận tài khoản Google có địa chỉ email đã được xác minh.'
            : isRevoked
              ? 'Quản trị viên đã tạm ngưng quyền truy cập của email này. Vui lòng liên hệ quản trị viên hoặc gửi yêu cầu xem xét lại.'
              : 'Email của bạn chưa nằm trong danh sách được phép truy cập Hệ Thống Theo Dõi Vệ Sinh 5S. Hãy gửi yêu cầu để quản trị viên phê duyệt.'}
        </p>

        {/* Existing request status box */}
        {ownRequest && (
          <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Trạng thái yêu cầu gần nhất
              </span>
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                  ownRequest.status === 'pending'
                    ? 'text-amber-700'
                    : ownRequest.status === 'approved'
                      ? 'text-emerald-700'
                      : 'text-rose-700'
                }`}
              >
                {ownRequest.status === 'pending' && <Clock className="h-3.5 w-3.5" />}
                {ownRequest.status === 'approved' && <CheckCircle2 className="h-3.5 w-3.5" />}
                {ownRequest.status === 'rejected' && <AlertCircle className="h-3.5 w-3.5" />}
                {REQUEST_STATUS_LABELS[ownRequest.status]}
              </span>
            </div>
            <div className="mt-2 text-xs text-slate-600 space-y-1">
              <p>
                <span className="font-medium text-slate-800">Họ tên:</span> {ownRequest.displayName}
              </p>
              <p>
                <span className="font-medium text-slate-800">Bộ phận:</span> {ownRequest.department}
              </p>
              {ownRequest.reason && (
                <p>
                  <span className="font-medium text-slate-800">Lý do:</span> {ownRequest.reason}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Access request submission form */}
        {canSubmitNewRequest && (
          <form onSubmit={handleRequestSubmit} className="mt-5 space-y-4 border-t border-slate-200 pt-5">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                {ownRequest?.status === 'rejected'
                  ? 'Gửi lại yêu cầu cấp quyền'
                  : 'Gửi yêu cầu cấp quyền đăng nhập'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Thông tin sẽ hiển thị trực tiếp trong mục Phân quyền của quản trị viên.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="req-display-name"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Họ và tên <span className="text-rose-600">*</span>
                </label>
                <input
                  id="req-display-name"
                  type="text"
                  required
                  maxLength={100}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Nguyễn Văn A"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                />
              </div>

              <div>
                <label
                  htmlFor="req-department"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Bộ phận / Xưởng <span className="text-rose-600">*</span>
                </label>
                <input
                  id="req-department"
                  type="text"
                  required
                  maxLength={100}
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="Xưởng cơ khí / KCS"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="req-reason"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Lý do đề nghị truy cập
              </label>
              <textarea
                id="req-reason"
                rows={2}
                maxLength={300}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Ví dụ: Phụ trách chấm điểm 5S khu vực kho vật tư..."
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

            {formSuccess && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-800"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
                <span>{formSuccess}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              <Send className="h-4 w-4" />
              {submitting ? 'Đang gửi yêu cầu...' : 'Gửi yêu cầu cấp quyền'}
            </button>
          </form>
        )}

        {/* Footer Actions */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5">
          <button
            type="button"
            onClick={handleRecheck}
            disabled={rechecking}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${rechecking ? 'animate-spin' : ''}`} />
            Kiểm tra lại quyền
          </button>

          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5" />
            Đăng xuất / Đổi tài khoản
          </button>
        </div>
      </div>
    </div>
  );
}
