import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { GoogleSignInButton } from './GoogleSignInButton';
import {
  detectMobileBrowserEnv,
  validateEmailSignInInput,
  validateRegistrationInput,
  validateResetEmailInput,
  type ValidatedRegistration,
} from '../utils/authValidation';
import {
  ALL_ROLES,
  REQUEST_STATUS_LABELS,
  ROLE_META,
  validateAccessRequestInput,
  type AccessRequestInput,
  type AccessRequestRecord,
  type EffectiveAccessResult,
} from '../utils/rbacLogic';

type AuthPanelMode = 'signin' | 'register' | 'reset';

interface LoginGateProps {
  loading: boolean;
  userEmail: string | null;
  userDisplayName: string | null;
  accessResult: EffectiveAccessResult;
  ownRequest: AccessRequestRecord | null;
  initialRequestDraft?: AccessRequestInput | null;
  isSigningIn: boolean;
  authError: string;
  onClearAuthError: () => void;
  onSignInGoogle: () => Promise<void>;
  onSignInEmail: (email: string, password: string) => Promise<void>;
  onRegisterEmail: (input: ValidatedRegistration) => Promise<void>;
  onSendPasswordReset: (email: string) => Promise<void>;
  onResendVerification: () => Promise<void>;
  onRecheckVerification: () => Promise<boolean>;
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
  initialRequestDraft,
  isSigningIn,
  authError,
  onClearAuthError,
  onSignInGoogle,
  onSignInEmail,
  onRegisterEmail,
  onSendPasswordReset,
  onResendVerification,
  onRecheckVerification,
  onSignOut,
  onRecheckAccess,
  onSubmitRequest,
}: LoginGateProps) {
  // Unauthenticated auth panel state
  const [mode, setMode] = useState<AuthPanelMode>('signin');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  const [regName, setRegName] = useState('');
  const [regDept, setRegDept] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [regReason, setRegReason] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);

  const [resetEmail, setResetEmail] = useState('');
  const [panelError, setPanelError] = useState('');
  const [panelSuccess, setPanelSuccess] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const mobileEnv = useMemo(
    () =>
      detectMobileBrowserEnv(
        typeof navigator !== 'undefined' ? navigator.userAgent : '',
      ),
    [],
  );

  const handleCopyCurrentLink = async () => {
    if (typeof window === 'undefined') return;
    const url = window.location.href;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const input = document.createElement('input');
        input.value = url;
        input.setAttribute('readonly', '');
        input.style.position = 'fixed';
        input.style.opacity = '0';
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
      }
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setCopiedLink(false);
    }
  };

  // Email verification state
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyFeedback, setVerifyFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );

  // Access request form state (for verified but not yet authorized accounts)
  const [displayName, setDisplayName] = useState(
    ownRequest?.displayName || initialRequestDraft?.displayName || userDisplayName || '',
  );
  const [department, setDepartment] = useState(
    ownRequest?.department || initialRequestDraft?.department || '',
  );
  const [reason, setReason] = useState(
    ownRequest?.reason || initialRequestDraft?.reason || '',
  );
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [rechecking, setRechecking] = useState(false);

  useEffect(() => {
    if (!displayName && (ownRequest?.displayName || initialRequestDraft?.displayName || userDisplayName)) {
      setDisplayName(
        ownRequest?.displayName || initialRequestDraft?.displayName || userDisplayName || '',
      );
    }
    if (!department && (ownRequest?.department || initialRequestDraft?.department)) {
      setDepartment(ownRequest?.department || initialRequestDraft?.department || '');
    }
    if (!reason && (ownRequest?.reason || initialRequestDraft?.reason)) {
      setReason(ownRequest?.reason || initialRequestDraft?.reason || '');
    }
  }, [ownRequest, initialRequestDraft, userDisplayName, displayName, department, reason]);

  const switchMode = (nextMode: AuthPanelMode) => {
    setMode(nextMode);
    setPanelError('');
    setPanelSuccess('');
    onClearAuthError();
  };

  const handleEmailSignInSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setPanelError('');
    setPanelSuccess('');
    onClearAuthError();

    const validation = validateEmailSignInInput({
      email: loginEmail,
      password: loginPassword,
    });
    if (!validation.ok) {
      setPanelError(validation.error);
      return;
    }

    setAuthBusy(true);
    try {
      await onSignInEmail(validation.value.email, validation.value.password);
    } catch (err) {
      setPanelError(
        err instanceof Error ? err.message : 'Không thể đăng nhập bằng email lúc này.',
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRegisterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setPanelError('');
    setPanelSuccess('');
    onClearAuthError();

    const validation = validateRegistrationInput({
      displayName: regName,
      department: regDept,
      email: regEmail,
      password: regPassword,
      confirmPassword: regConfirmPassword,
      reason: regReason,
    });
    if (!validation.ok) {
      setPanelError(validation.error);
      return;
    }

    setAuthBusy(true);
    try {
      await onRegisterEmail(validation.value);
    } catch (err) {
      setPanelError(
        err instanceof Error ? err.message : 'Không thể đăng ký tài khoản mới lúc này.',
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleResetSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setPanelError('');
    setPanelSuccess('');
    onClearAuthError();

    const validation = validateResetEmailInput(resetEmail);
    if (!validation.ok) {
      setPanelError(validation.error);
      return;
    }

    setAuthBusy(true);
    try {
      await onSendPasswordReset(validation.email);
      setPanelSuccess(
        `Đã gửi liên kết đặt lại mật khẩu tới ${validation.email}. Vui lòng kiểm tra hộp thư (kể cả mục Thư rác / Spam).`,
      );
    } catch (err) {
      setPanelError(
        err instanceof Error ? err.message : 'Không thể gửi email đặt lại mật khẩu lúc này.',
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleResendVerificationClick = async () => {
    setVerifyBusy(true);
    setVerifyFeedback(null);
    try {
      await onResendVerification();
      setVerifyFeedback({
        type: 'ok',
        text: 'Đã gửi lại email xác minh. Vui lòng mở hộp thư và nhấn vào liên kết xác nhận.',
      });
    } catch (err) {
      setVerifyFeedback({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Không thể gửi lại email xác minh lúc này. Vui lòng thử lại sau ít phút.',
      });
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleRecheckVerificationClick = async () => {
    setVerifyBusy(true);
    setVerifyFeedback(null);
    try {
      const verified = await onRecheckVerification();
      if (!verified) {
        setVerifyFeedback({
          type: 'err',
          text: 'Email vẫn chưa được xác minh. Hãy nhấn vào liên kết trong hộp thư của bạn rồi thử kiểm tra lại.',
        });
      }
    } catch (err) {
      setVerifyFeedback({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Không thể kiểm tra trạng thái xác minh lúc này.',
      });
    } finally {
      setVerifyBusy(false);
    }
  };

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
      <div className="min-h-screen min-h-dvh bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-xs text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-teal-50 text-teal-700 border border-teal-200/70">
            <ClipboardCheck className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-bold tracking-tight text-slate-900">5S_OAD</h1>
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

  // Unauthenticated state: Sign in (Google or Email/Password) & Register new account
  if (accessResult.reason === 'unauthenticated') {
    const displayedError = panelError || authError;

    return (
      <div className="min-h-screen min-h-dvh bg-slate-50 text-slate-900 flex flex-col justify-center px-4 py-8 sm:px-6">
        <div className="mx-auto w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          {/* Left editorial summary column */}
          <div className="order-last lg:order-first lg:col-span-5 bg-slate-900 text-white p-7 sm:p-9 flex flex-col justify-between gap-8">
            <div>
              <div className="inline-flex items-center gap-2.5 text-teal-300">
                <ClipboardCheck className="h-5 w-5" />
                <span className="font-mono text-xs font-semibold tracking-wider uppercase">
                  BHVS 002/1 · 5S
                </span>
              </div>
              <h1 className="mt-4 text-2xl sm:text-3xl font-bold tracking-tight text-white leading-tight">
                5S_OAD
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">
                Quản lý chấm điểm vệ sinh định kỳ ngày, tuần, tháng theo khu vực, lưu ảnh minh
                chứng trước/sau 5S và đồng bộ dữ liệu tập trung.
              </p>
            </div>

            <div className="space-y-3 border-t border-slate-800 pt-6">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Phân cấp quyền truy cập (hỗ trợ đa vai trò)
              </p>
              <dl className="space-y-2.5 text-xs">
                {ALL_ROLES.map((roleKey) => (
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

          {/* Right auth card */}
          <div className="order-first lg:order-last lg:col-span-7 p-6 sm:p-9 flex flex-col justify-center">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-teal-700">
                <Lock className="h-4 w-4" />
                <span className="text-xs font-semibold uppercase tracking-wider">
                  Xác thực tài khoản
                </span>
              </div>
            </div>

            {/* Clean underline tabs for Sign In vs Register */}
            {mode !== 'reset' && (
              <div
                role="tablist"
                aria-label="Chọn phương thức xác thực"
                className="mt-4 flex border-b border-slate-200 gap-6"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signin'}
                  onClick={() => switchMode('signin')}
                  className={`pb-2.5 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
                    mode === 'signin'
                      ? 'border-teal-700 text-teal-800'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Đăng nhập
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'register'}
                  onClick={() => switchMode('register')}
                  className={`pb-2.5 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap inline-flex items-center gap-1.5 ${
                    mode === 'register'
                      ? 'border-teal-700 text-teal-800'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Đăng ký tài khoản mới
                </button>
              </div>
            )}

            {mobileEnv.isInAppBrowser && (
              <div
                role="status"
                className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950 space-y-2.5"
              >
                <div className="flex items-start gap-2">
                  <ExternalLink className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
                  <div className="leading-relaxed">
                    <p className="font-semibold text-amber-900">
                      Đang mở trong trình duyệt nội bộ ({mobileEnv.inAppName || 'Ứng dụng'})
                    </p>
                    <p className="mt-0.5 text-amber-800">
                      Google chặn đăng nhập trực tiếp trong trình duyệt tích hợp của Zalo,
                      Messenger, Facebook hoặc WhatsApp (dễ gây màn hình trắng). Hãy mở liên kết
                      này bằng <strong>Safari</strong> hoặc <strong>Chrome</strong>, hoặc đăng nhập
                      trực tiếp bằng <strong>Email &amp; Mật khẩu</strong> bên dưới.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCopyCurrentLink}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100/60 transition-colors"
                >
                  {copiedLink ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      Đã sao chép link — hãy dán vào Chrome / Safari
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Sao chép link để mở bằng Chrome / Safari
                    </>
                  )}
                </button>
              </div>
            )}

            {displayedError && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-800 leading-relaxed"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{displayedError}</span>
              </div>
            )}

            {panelSuccess && (
              <div
                role="status"
                className="mt-4 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs text-emerald-800 leading-relaxed"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
                <span>{panelSuccess}</span>
              </div>
            )}

            {/* SIGN IN PANEL */}
            {mode === 'signin' && (
              <div className="mt-5 space-y-5">
                <div>
                  <GoogleSignInButton
                    fullWidth
                    onClick={() => {
                      setPanelError('');
                      setPanelSuccess('');
                      void onSignInGoogle();
                    }}
                    disabled={isSigningIn || authBusy}
                    label={isSigningIn ? 'Đang kết nối Google...' : 'Sign in with Google'}
                  />
                </div>

                <div className="relative flex items-center">
                  <div className="flex-1 border-t border-slate-200" />
                  <span className="px-3 text-xs font-medium text-slate-400">
                    hoặc đăng nhập bằng Email
                  </span>
                  <div className="flex-1 border-t border-slate-200" />
                </div>

                <form onSubmit={handleEmailSignInSubmit} className="space-y-3.5" noValidate>
                  <div>
                    <label
                      htmlFor="login-email"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Email đăng nhập (Công ty / Gmail)
                    </label>
                    <input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="vutha@case-smq.vn"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label
                        htmlFor="login-password"
                        className="block text-xs font-medium text-slate-700"
                      >
                        Mật khẩu
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setResetEmail(loginEmail);
                          switchMode('reset');
                        }}
                        className="text-xs font-medium text-teal-700 hover:text-teal-900"
                      >
                        Quên mật khẩu?
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        id="login-password"
                        type={showLoginPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        required
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Nhập mật khẩu (tối thiểu 6 ký tự)"
                        className="w-full rounded-lg border border-slate-300 bg-white pl-3 pr-10 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPassword((prev) => !prev)}
                        aria-label={showLoginPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                      >
                        {showLoginPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={authBusy || isSigningIn}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60 transition-colors whitespace-nowrap"
                  >
                    <Mail className="h-4 w-4" />
                    {authBusy ? 'Đang đăng nhập...' : 'Đăng nhập bằng Email'}
                  </button>
                </form>

                <p className="text-xs leading-relaxed text-slate-500">
                  Chưa có tài khoản? Chuyển sang mục{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('register')}
                    className="font-semibold text-teal-700 hover:text-teal-900 underline underline-offset-2"
                  >
                    Đăng ký tài khoản mới
                  </button>{' '}
                  hoặc đăng nhập Google để gửi yêu cầu phê duyệt quyền truy cập.
                </p>
              </div>
            )}

            {/* REGISTER NEW ACCOUNT PANEL */}
            {mode === 'register' && (
              <form onSubmit={handleRegisterSubmit} className="mt-5 space-y-3.5" noValidate>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="reg-display-name"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Họ và tên <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="reg-display-name"
                      type="text"
                      autoComplete="name"
                      required
                      maxLength={100}
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="Nguyễn Văn A"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="reg-department"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Lab <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="reg-department"
                      type="text"
                      required
                      maxLength={100}
                      value={regDept}
                      onChange={(e) => setRegDept(e.target.value)}
                      placeholder="Ví dụ: Lab Hóa"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="reg-email"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Địa chỉ Email (Công ty hoặc Gmail) <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    autoComplete="email"
                    required
                    maxLength={120}
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="vutha@case-smq.vn"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="reg-password"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Mật khẩu <span className="text-rose-600">*</span>
                    </label>
                    <div className="relative">
                      <input
                        id="reg-password"
                        type={showRegPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        minLength={6}
                        maxLength={128}
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Ít nhất 6 ký tự"
                        className="w-full rounded-lg border border-slate-300 bg-white pl-3 pr-9 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegPassword((prev) => !prev)}
                        aria-label={showRegPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                      >
                        {showRegPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="reg-confirm-password"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Xác nhận mật khẩu <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="reg-confirm-password"
                      type={showRegPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      minLength={6}
                      maxLength={128}
                      value={regConfirmPassword}
                      onChange={(e) => setRegConfirmPassword(e.target.value)}
                      placeholder="Nhập lại mật khẩu"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="reg-reason"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Khu vực phụ trách / Ghi chú (tùy chọn)
                  </label>
                  <input
                    id="reg-reason"
                    type="text"
                    maxLength={300}
                    value={regReason}
                    onChange={(e) => setRegReason(e.target.value)}
                    placeholder="Ví dụ: Phụ trách thực hiện 5S khu vực KV-01"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                  />
                </div>

                <button
                  type="submit"
                  disabled={authBusy || isSigningIn}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  <UserPlus className="h-4 w-4" />
                  {authBusy ? 'Đang tạo tài khoản...' : 'Tạo tài khoản mới'}
                </button>

                <p className="text-xs leading-relaxed text-slate-500">
                  Hệ thống sẽ gửi liên kết xác minh vào hộp thư của bạn. Sau khi xác minh, quản trị
                  viên sẽ phê duyệt vai trò và phạm vi khu vực 5S cho tài khoản.
                </p>
              </form>
            )}

            {/* PASSWORD RESET PANEL */}
            {mode === 'reset' && (
              <div className="mt-4 space-y-4">
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Quay lại đăng nhập
                </button>

                <div>
                  <h2 className="text-lg font-bold tracking-tight text-slate-900">
                    Đặt lại mật khẩu
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    Nhập địa chỉ email đã đăng ký. Hệ thống sẽ gửi liên kết tạo mật khẩu mới tới
                    hộp thư của bạn.
                  </p>
                </div>

                <form onSubmit={handleResetSubmit} className="space-y-3.5" noValidate>
                  <div>
                    <label
                      htmlFor="reset-email"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Email đã đăng ký (Công ty / Gmail)
                    </label>
                    <input
                      id="reset-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="vutha@case-smq.vn"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={authBusy}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60 transition-colors whitespace-nowrap"
                  >
                    <KeyRound className="h-4 w-4" />
                    {authBusy ? 'Đang gửi email...' : 'Gửi liên kết đặt lại mật khẩu'}
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Signed in, but email not verified yet (e.g. newly registered Email/Password account)
  if (accessResult.reason === 'unverified_email') {
    return (
      <div className="min-h-screen min-h-dvh bg-slate-50 text-slate-900 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border bg-amber-50 text-amber-700 border-amber-200">
              <Mail className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-lg font-bold tracking-tight text-slate-900">
                Xác minh địa chỉ email để tiếp tục
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Tài khoản:{' '}
                <span className="font-mono font-medium text-slate-900 break-all">
                  {userEmail || 'Không xác định'}
                </span>
              </p>
            </div>
          </div>

          <p className="mt-4 text-sm leading-relaxed text-slate-600">
            Chúng tôi đã gửi liên kết xác minh tới hộp thư của bạn (kiểm tra cả thư mục Spam / Thư
            rác). Sau khi nhấn vào liên kết xác minh, bấm nút bên dưới để tiếp tục vào hệ thống{' '}
            <strong>5S_OAD</strong>.
          </p>

          {verifyFeedback && (
            <div
              role={verifyFeedback.type === 'err' ? 'alert' : 'status'}
              className={`mt-4 flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs ${
                verifyFeedback.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
              }`}
            >
              {verifyFeedback.type === 'ok' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
              )}
              <span>{verifyFeedback.text}</span>
            </div>
          )}

          <div className="mt-6 flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={handleRecheckVerificationClick}
              disabled={verifyBusy}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${verifyBusy ? 'animate-spin' : ''}`} />
              Tôi đã xác minh — Kiểm tra lại
            </button>
            <button
              type="button"
              onClick={handleResendVerificationClick}
              disabled={verifyBusy}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              <Send className="h-3.5 w-3.5" />
              Gửi lại email
            </button>
          </div>

          <div className="mt-5 border-t border-slate-200 pt-4 flex justify-end">
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              Đăng xuất / Đổi tài khoản
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Signed in & verified, but not authorized OR revoked
  const isRevoked = accessResult.reason === 'revoked';
  const canSubmitNewRequest = !ownRequest || ownRequest.status === 'rejected';

  return (
    <div className="min-h-screen min-h-dvh bg-slate-50 text-slate-900 flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs">
        <div className="flex items-start gap-3.5">
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${
              isRevoked
                ? 'bg-rose-50 text-rose-700 border-rose-200'
                : 'bg-amber-50 text-amber-700 border-amber-200'
            }`}
          >
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-bold tracking-tight text-slate-900">
              {isRevoked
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
          {isRevoked
            ? 'Quản trị viên đã tạm ngưng quyền truy cập của email này. Vui lòng liên hệ quản trị viên hoặc gửi yêu cầu xem xét lại.'
            : 'Email của bạn chưa nằm trong danh sách được phép truy cập ứng dụng 5S_OAD. Hãy gửi yêu cầu để quản trị viên phê duyệt.'}
        </p>

        {authError && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
            <span>{authError}</span>
          </div>
        )}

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
