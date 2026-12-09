import { getApps, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  browserLocalPersistence,
  browserPopupRedirectResolver,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  getAuth,
  getRedirectResult,
  inMemoryPersistence,
  initializeAuth,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  updateProfile,
  type Auth,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  detectMobileBrowserEnv,
  isSameOriginAsAuthDomain,
  shouldFallbackToRedirect,
} from './authValidation';

export const SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/gmail.send',
] as const;

export const GMAIL_SEND_SCOPE = 'https://www.googleapis.com/auth/gmail.send';

export const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);

function createMobileSafeAuth(): Auth {
  // Use browserLocalPersistence -> browserSessionPersistence -> inMemoryPersistence
  // to prevent iOS Safari & mobile WebView IndexedDB lockups that cause blank/stuck login screens.
  try {
    return initializeAuth(app, {
      persistence: [
        browserLocalPersistence,
        browserSessionPersistence,
        inMemoryPersistence,
      ],
      popupRedirectResolver: browserPopupRedirectResolver,
    });
  } catch {
    return getAuth(app);
  }
}

export const auth = createMobileSafeAuth();
auth.languageCode = 'vi';

const basicProvider = new GoogleAuthProvider();
basicProvider.setCustomParameters({ prompt: 'select_account' });

const sheetsProvider = new GoogleAuthProvider();
sheetsProvider.setCustomParameters({ prompt: 'select_account' });
for (const scope of SCOPES) {
  sheetsProvider.addScope(scope);
}

// Flag to indicate if a sign-in popup flow is currently in progress.
let isSigningIn = false;
// Strictly in-memory OAuth access token cache (never written to localStorage/sessionStorage).
let cachedAccessToken: string | null = null;
let cachedGmailAccessToken: string | null = null;
let cachedGmailSenderEmail: string | null = null;

function isRunningInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function getCurrentUserAgent(): string {
  if (typeof navigator === 'undefined') return '';
  return navigator.userAgent || '';
}

function getCurrentHostname(): string {
  if (typeof window === 'undefined') return '';
  return window.location.hostname || '';
}

export function subscribeAuthUser(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

export function initAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void,
): () => void {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        cachedGmailAccessToken = null;
        cachedGmailSenderEmail = null;
        onAuthFailure?.();
      }
    } else {
      cachedAccessToken = null;
      cachedGmailAccessToken = null;
      cachedGmailSenderEmail = null;
      onAuthFailure?.();
    }
  });
}

export async function completeGoogleRedirectIfNeeded(): Promise<User | null> {
  if (isRunningInIframe()) return null;
  if (!isSameOriginAsAuthDomain(getCurrentHostname(), firebaseConfig.authDomain)) {
    return null;
  }
  const env = detectMobileBrowserEnv(getCurrentUserAgent());
  if (env.isInAppBrowser) return null;

  // Guard against mobile Safari getRedirectResult hangs with a hard timeout
  const timeoutPromise = new Promise<null>((resolve) => {
    setTimeout(() => resolve(null), 5000);
  });
  const result = await Promise.race([
    getRedirectResult(auth, browserPopupRedirectResolver),
    timeoutPromise,
  ]);
  if (!result) return null;
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (credential?.accessToken) {
    cachedAccessToken = credential.accessToken;
  }
  return result.user;
}

export async function signInForAppAccess(): Promise<{
  user: User | null;
  accessToken: string | null;
  redirected?: boolean;
}> {
  if (isSigningIn) {
    return { user: auth.currentUser, accessToken: cachedAccessToken };
  }
  const ua = getCurrentUserAgent();
  const env = detectMobileBrowserEnv(ua);
  if (env.isInAppBrowser) {
    throw new Error(
      `Trình duyệt tích hợp (${env.inAppName || 'WebView'}) chặn đăng nhập Google và dễ gây màn hình trắng. Hãy nhấn nút chia sẻ/menu góc trên để mở bằng Safari hoặc Chrome, hoặc dùng tài khoản Email & Mật khẩu bên dưới.`,
    );
  }

  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, basicProvider, browserPopupRedirectResolver);
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (err) {
    if (
      shouldFallbackToRedirect(
        err,
        isRunningInIframe(),
        ua,
        getCurrentHostname(),
        firebaseConfig.authDomain,
      )
    ) {
      await signInWithRedirect(auth, basicProvider, browserPopupRedirectResolver);
      return { user: null, accessToken: null, redirected: true };
    }
    throw err;
  } finally {
    isSigningIn = false;
  }
}

export async function registerWithEmailPassword(
  email: string,
  password: string,
  displayName: string,
): Promise<User> {
  const credential = await createUserWithEmailAndPassword(auth, email, password);
  if (displayName.trim()) {
    await updateProfile(credential.user, { displayName: displayName.trim() });
  }
  await sendEmailVerification(credential.user);
  return credential.user;
}

export async function signInWithEmailPassword(email: string, password: string): Promise<User> {
  const credential = await signInWithEmailAndPassword(auth, email, password);
  return credential.user;
}

export async function sendPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email);
}

export async function resendVerificationEmail(): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Phiên đăng nhập không tồn tại. Vui lòng đăng nhập lại.');
  }
  await sendEmailVerification(auth.currentUser);
}

export async function reloadAuthUser(): Promise<User | null> {
  if (!auth.currentUser) return null;
  await auth.currentUser.reload();
  await auth.currentUser.getIdToken(true);
  return auth.currentUser;
}

export async function googleSignIn(): Promise<{ user: User; accessToken: string }> {
  const env = detectMobileBrowserEnv(getCurrentUserAgent());
  if (env.isInAppBrowser) {
    throw new Error(
      `Vui lòng mở ứng dụng bằng Safari hoặc Chrome (thay vì trình duyệt trong ${env.inAppName || 'ứng dụng'}) để kết nối Google Sheets.`,
    );
  }
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, sheetsProvider, browserPopupRedirectResolver);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Không thể lấy mã truy cập Google Sheets từ phiên đăng nhập.');
    }
    cachedAccessToken = credential.accessToken;
    cachedGmailAccessToken = credential.accessToken;
    cachedGmailSenderEmail = result.user.email ?? null;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export async function signInForGmailSend(options?: {
  forceConsent?: boolean;
}): Promise<{ user: User; accessToken: string; senderEmail: string | null }> {
  const env = detectMobileBrowserEnv(getCurrentUserAgent());
  if (env.isInAppBrowser) {
    throw new Error(
      `Trình duyệt trong ${env.inAppName || 'ứng dụng'} không hỗ trợ cửa sổ đăng nhập Google. Vui lòng mở ứng dụng bằng Safari hoặc Chrome, hoặc dùng nút Sao chép / Mở Gmail Web bên dưới.`,
    );
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({
    prompt: options?.forceConsent ? 'consent select_account' : 'select_account',
  });
  for (const scope of SCOPES) {
    provider.addScope(scope);
  }

  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider, browserPopupRedirectResolver);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Không thể lấy phiên gửi Gmail từ Google. Vui lòng thử lại.');
    }
    cachedAccessToken = credential.accessToken;
    cachedGmailAccessToken = credential.accessToken;
    cachedGmailSenderEmail = result.user.email ?? null;
    return {
      user: result.user,
      accessToken: cachedGmailAccessToken,
      senderEmail: cachedGmailSenderEmail,
    };
  } finally {
    isSigningIn = false;
  }
}

export async function getAccessToken(): Promise<string | null> {
  return cachedAccessToken;
}

export function getGmailAccessToken(): string | null {
  return cachedGmailAccessToken;
}

export function getGmailSenderEmail(): string | null {
  return cachedGmailSenderEmail;
}

export function clearAccessToken(): void {
  cachedAccessToken = null;
}

export function clearGmailAccessToken(): void {
  cachedGmailAccessToken = null;
  cachedGmailSenderEmail = null;
}

export async function logout(): Promise<void> {
  await auth.signOut();
  cachedAccessToken = null;
  cachedGmailAccessToken = null;
  cachedGmailSenderEmail = null;
}
