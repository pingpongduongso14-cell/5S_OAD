const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface EmailSignInInput {
  email: string;
  password: string;
}

export interface RegistrationInput {
  displayName: string;
  department: string;
  email: string;
  password: string;
  confirmPassword: string;
  reason: string;
}

export interface ValidatedRegistration {
  displayName: string;
  department: string;
  email: string;
  password: string;
  reason: string;
}

export function validateEmailSignInInput(
  input: EmailSignInInput,
): { ok: true; value: EmailSignInInput } | { ok: false; error: string } {
  const email = input.email.trim().toLowerCase();
  const password = input.password;

  if (email.length < 5 || email.length > 120 || !EMAIL_PATTERN.test(email)) {
    return { ok: false, error: 'Vui lòng nhập địa chỉ email hợp lệ (5–120 ký tự).' };
  }
  if (!password || password.length < 6) {
    return { ok: false, error: 'Mật khẩu phải có ít nhất 6 ký tự.' };
  }
  if (password.length > 128) {
    return { ok: false, error: 'Mật khẩu tối đa 128 ký tự.' };
  }

  return { ok: true, value: { email, password } };
}

export function validateRegistrationInput(
  input: RegistrationInput,
): { ok: true; value: ValidatedRegistration } | { ok: false; error: string } {
  const displayName = input.displayName.trim();
  const department = input.department.trim();
  const email = input.email.trim().toLowerCase();
  const password = input.password;
  const confirmPassword = input.confirmPassword;
  const reason = input.reason.trim();

  if (displayName.length < 1 || displayName.length > 100) {
    return { ok: false, error: 'Vui lòng nhập họ và tên (1–100 ký tự).' };
  }
  if (department.length < 1 || department.length > 100) {
    return { ok: false, error: 'Vui lòng nhập tên Lab (1–100 ký tự).' };
  }
  if (email.length < 5 || email.length > 120 || !EMAIL_PATTERN.test(email)) {
    return { ok: false, error: 'Địa chỉ email không hợp lệ (5–120 ký tự).' };
  }
  if (password.length < 6) {
    return { ok: false, error: 'Mật khẩu phải có ít nhất 6 ký tự.' };
  }
  if (password.length > 128) {
    return { ok: false, error: 'Mật khẩu tối đa 128 ký tự.' };
  }
  if (password !== confirmPassword) {
    return { ok: false, error: 'Mật khẩu xác nhận không khớp.' };
  }
  if (reason.length > 300) {
    return { ok: false, error: 'Ghi chú / lý do đăng ký tối đa 300 ký tự.' };
  }

  return {
    ok: true,
    value: {
      displayName,
      department,
      email,
      password,
      reason,
    },
  };
}

export function validateResetEmailInput(
  emailRaw: string,
): { ok: true; email: string } | { ok: false; error: string } {
  const email = emailRaw.trim().toLowerCase();
  if (email.length < 5 || email.length > 120 || !EMAIL_PATTERN.test(email)) {
    return { ok: false, error: 'Vui lòng nhập địa chỉ email đã đăng ký hợp lệ.' };
  }
  return { ok: true, email };
}

export function extractFirebaseAuthCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error && typeof error.code === 'string') {
    return error.code;
  }
  if (error instanceof Error) {
    const match = /\((auth\/[a-z0-9-]+)\)/i.exec(error.message);
    if (match) return match[1].toLowerCase();
  }
  return '';
}

export interface MobileBrowserEnv {
  isMobile: boolean;
  isIOS: boolean;
  isInAppBrowser: boolean;
  inAppName: string | null;
}

export function detectMobileBrowserEnv(userAgent = ''): MobileBrowserEnv {
  const ua = userAgent || '';
  const isIOS = /iPhone|iPad|iPod/i.test(ua);
  const isMobile = isIOS || /Android|Mobile|webOS|BlackBerry|IEMobile|Opera Mini/i.test(ua);

  const inAppPatterns: Array<{ name: string; regex: RegExp }> = [
    { name: 'Zalo', regex: /Zalo/i },
    { name: 'Messenger', regex: /FBAN\/Messenger|Messenger/i },
    { name: 'Facebook', regex: /FBAN|FBAV|FB_IAB/i },
    { name: 'Instagram', regex: /Instagram/i },
    { name: 'LINE', regex: /Line\//i },
    { name: 'TikTok', regex: /BytedanceWebview|musical_ly|TikTok/i },
    { name: 'WeChat', regex: /MicroMessenger/i },
    { name: 'WhatsApp', regex: /WhatsApp/i },
    { name: 'WebView', regex: /; wv\)/i },
  ];

  for (const item of inAppPatterns) {
    if (item.regex.test(ua)) {
      return {
        isMobile: true,
        isIOS,
        isInAppBrowser: true,
        inAppName: item.name,
      };
    }
  }

  return {
    isMobile,
    isIOS,
    isInAppBrowser: false,
    inAppName: null,
  };
}

export function isSameOriginAsAuthDomain(currentHostname = '', authDomain = ''): boolean {
  const host = currentHostname.trim().toLowerCase();
  const domain = authDomain.trim().toLowerCase();
  return Boolean(host && domain && host === domain);
}

export function shouldFallbackToRedirect(
  error: unknown,
  isInIframe: boolean,
  userAgent = '',
  currentHostname = '',
  authDomain = '',
): boolean {
  if (isInIframe) return false;
  // Modern browsers (Chrome 115+, Safari, Edge, Firefox) partition third-party sessionStorage.
  // Calling signInWithRedirect when the app runs on a different host than Firebase's authDomain
  // (e.g. *.run.app or *.github.io vs *.firebaseapp.com) fails with "missing initial state".
  if (!isSameOriginAsAuthDomain(currentHostname, authDomain)) return false;
  const env = detectMobileBrowserEnv(userAgent);
  if (env.isInAppBrowser || env.isIOS) return false;
  const code = extractFirebaseAuthCode(error);
  return (
    code === 'auth/popup-blocked' ||
    code === 'auth/operation-not-supported-in-this-environment'
  );
}

export function formatFirebaseAuthError(error: unknown, currentHostname = ''): string {
  const code = extractFirebaseAuthCode(error);
  const host = currentHostname.trim();

  const rawMessage = error instanceof Error ? error.message : '';
  if (
    code === 'auth/missing-initial-state' ||
    /missing initial state|sessionstorage is inaccessible/i.test(rawMessage)
  ) {
    return 'Trình duyệt đang chặn bộ nhớ phiên (sessionStorage / cookie bên thứ ba) nên không thể hoàn tất đăng nhập Google. Hãy mở bằng trình duyệt Chrome/Safari ở chế độ thường (không ẩn danh), cho phép Popup, hoặc đăng nhập bằng Email & Mật khẩu bên dưới.';
  }

  switch (code) {
    case 'auth/unauthorized-domain':
      return host
        ? `Tên miền "${host}" chưa được cấp phép đăng nhập trong Firebase. Quản trị viên cần thêm "${host}" vào Firebase Console → Authentication → Settings → Authorized domains.`
        : 'Tên miền hiện tại chưa được cấp phép đăng nhập trong Firebase Console → Authentication → Settings → Authorized domains.';
    case 'auth/popup-blocked':
      return 'Trình duyệt đang chặn cửa sổ bật lên (Popup) đăng nhập Google. Vui lòng chọn "Luôn cho phép Popup" cho trang này rồi nhấn lại, hoặc đăng nhập trực tiếp bằng Email & Mật khẩu bên dưới.';
    case 'auth/popup-closed-by-user':
      return 'Bạn đã đóng cửa sổ đăng nhập Google trước khi hoàn tất. Vui lòng thử lại.';
    case 'auth/cancelled-popup-request':
      return 'Yêu cầu đăng nhập trước đó đã bị hủy do mở nhiều cửa sổ cùng lúc. Vui lòng nhấn lại nút đăng nhập.';
    case 'auth/operation-not-allowed':
      return 'Phương thức đăng nhập bằng Email/Mật khẩu chưa được bật trong Firebase Console. Quản trị viên cần bật tại Authentication → Sign-in method → Email/Password.';
    case 'auth/email-already-in-use':
      return 'Địa chỉ email này đã được đăng ký trước đó. Vui lòng chuyển sang tab Đăng nhập hoặc dùng Quên mật khẩu.';
    case 'auth/invalid-email':
      return 'Địa chỉ email không đúng định dạng.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email hoặc mật khẩu không chính xác. Nếu tài khoản tạo bằng Google, hãy dùng nút "Sign in with Google".';
    case 'auth/weak-password':
      return 'Mật khẩu quá yếu. Vui lòng đặt mật khẩu tối thiểu 6 ký tự (nên kết hợp chữ và số).';
    case 'auth/account-exists-with-different-credential':
      return 'Email này đã liên kết với một phương thức đăng nhập khác (Google hoặc Email/Mật khẩu). Vui lòng đăng nhập bằng phương thức ban đầu.';
    case 'auth/too-many-requests':
      return 'Bạn thao tác quá nhiều lần liên tiếp. Vui lòng chờ vài phút rồi thử lại.';
    case 'auth/network-request-failed':
      return 'Không thể kết nối máy chủ xác thực Google/Firebase. Vui lòng kiểm tra kết nối mạng và thử lại.';
    case 'auth/user-disabled':
      return 'Tài khoản này đã bị vô hiệu hóa bởi quản trị viên.';
    default:
      if (rawMessage && !rawMessage.startsWith('Firebase:')) {
        return rawMessage;
      }
      return 'Không thể hoàn tất xác thực tài khoản lúc này. Vui lòng thử lại sau.';
  }
}
