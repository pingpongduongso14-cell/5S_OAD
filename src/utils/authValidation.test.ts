import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectMobileBrowserEnv,
  extractFirebaseAuthCode,
  formatFirebaseAuthError,
  shouldFallbackToRedirect,
  validateEmailSignInInput,
  validateRegistrationInput,
  validateResetEmailInput,
} from './authValidation';

test('validateRegistrationInput validates required fields, password strength, and confirmation', () => {
  const valid = validateRegistrationInput({
    displayName: '  Nguyễn Văn A  ',
    department: '  Lab Hóa  ',
    email: '  NhanSu5S@Company.VN ',
    password: 'StrongPassword123',
    confirmPassword: 'StrongPassword123',
    reason: ' Phụ trách khu vực KV-01 ',
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.value.email, 'nhansu5s@company.vn');
    assert.equal(valid.value.displayName, 'Nguyễn Văn A');
    assert.equal(valid.value.department, 'Lab Hóa');
    assert.equal(valid.value.reason, 'Phụ trách khu vực KV-01');
  }

  const mismatch = validateRegistrationInput({
    displayName: 'Nguyễn Văn A',
    department: 'Lab Hóa',
    email: 'test@company.vn',
    password: 'password1',
    confirmPassword: 'password2',
    reason: '',
  });
  assert.equal(mismatch.ok, false);

  const shortPwd = validateRegistrationInput({
    displayName: 'Nguyễn Văn A',
    department: 'Lab Hóa',
    email: 'test@company.vn',
    password: '123',
    confirmPassword: '123',
    reason: '',
  });
  assert.equal(shortPwd.ok, false);

  const missingDept = validateRegistrationInput({
    displayName: 'Nguyễn Văn A',
    department: '   ',
    email: 'test@company.vn',
    password: 'password123',
    confirmPassword: 'password123',
    reason: '',
  });
  assert.equal(missingDept.ok, false);
});

test('validateEmailSignInInput and validateResetEmailInput enforce email and password constraints', () => {
  assert.equal(
    validateEmailSignInInput({ email: 'user@example.com', password: 'secret123' }).ok,
    true,
  );
  assert.equal(
    validateEmailSignInInput({ email: 'bad-email', password: 'secret123' }).ok,
    false,
  );
  assert.equal(
    validateEmailSignInInput({ email: 'user@example.com', password: '123' }).ok,
    false,
  );
  assert.equal(validateResetEmailInput('user@example.com').ok, true);
  assert.equal(validateResetEmailInput('invalid').ok, false);
});

test('formatFirebaseAuthError maps unauthorized-domain, popup-blocked, operation-not-allowed, and credential errors', () => {
  const unauthDomain = formatFirebaseAuthError(
    { code: 'auth/unauthorized-domain' },
    'team.github.io',
  );
  assert.ok(unauthDomain.includes('team.github.io'));
  assert.ok(unauthDomain.includes('Authorized domains'));

  const opNotAllowed = formatFirebaseAuthError({ code: 'auth/operation-not-allowed' });
  assert.ok(opNotAllowed.includes('Email/Password'));

  const invalidCred = formatFirebaseAuthError(
    new Error('Firebase: Error (auth/invalid-credential).'),
  );
  assert.equal(
    extractFirebaseAuthCode(new Error('Firebase: Error (auth/invalid-credential).')),
    'auth/invalid-credential',
  );
  assert.ok(invalidCred.includes('Email hoặc mật khẩu không chính xác'));

  const missingStateMsg = formatFirebaseAuthError(
    new Error(
      'Unable to process request due to missing initial state. This may happen if browser sessionStorage is inaccessible or accidentally cleared.',
    ),
  );
  assert.ok(missingStateMsg.includes('sessionStorage'));
  assert.ok(missingStateMsg.includes('Email & Mật khẩu'));

  const sameHost = 'dulcet-buffer-15v9p.firebaseapp.com';
  assert.equal(
    shouldFallbackToRedirect({ code: 'auth/popup-blocked' }, false, '', sameHost, sameHost),
    true,
  );
  assert.equal(
    shouldFallbackToRedirect(
      { code: 'auth/popup-blocked' },
      false,
      '',
      'ais-pre-example.asia-northeast1.run.app',
      sameHost,
    ),
    false,
  );
  assert.equal(
    shouldFallbackToRedirect({ code: 'auth/popup-blocked' }, true, '', sameHost, sameHost),
    false,
  );
  assert.equal(
    shouldFallbackToRedirect({ code: 'auth/popup-closed-by-user' }, false, '', sameHost, sameHost),
    false,
  );
});

test('detectMobileBrowserEnv and shouldFallbackToRedirect protect iOS Safari, in-app WebViews, and cross-origin hosts', () => {
  const zaloUA =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Zalo iOS/240101';
  const messengerUA =
    'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Mobile Safari/537.36 [FBAN/MessengerForiOS;FBAV/440.0]';
  const whatsappUA = 'WhatsApp/2.24.1';
  const androidWebViewUA =
    'Mozilla/5.0 (Linux; Android 13; SM-A536E Build/TP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/118.0.0.0 Mobile Safari/537.36';
  const iosSafariUA =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
  const androidChromeUA =
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36';
  const desktopChromeUA =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

  assert.deepEqual(detectMobileBrowserEnv(zaloUA), {
    isMobile: true,
    isIOS: true,
    isInAppBrowser: true,
    inAppName: 'Zalo',
  });
  assert.equal(detectMobileBrowserEnv(messengerUA).inAppName, 'Messenger');
  assert.equal(detectMobileBrowserEnv(whatsappUA).inAppName, 'WhatsApp');
  assert.equal(detectMobileBrowserEnv(androidWebViewUA).inAppName, 'WebView');

  assert.deepEqual(detectMobileBrowserEnv(iosSafariUA), {
    isMobile: true,
    isIOS: true,
    isInAppBrowser: false,
    inAppName: null,
  });
  assert.deepEqual(detectMobileBrowserEnv(androidChromeUA), {
    isMobile: true,
    isIOS: false,
    isInAppBrowser: false,
    inAppName: null,
  });
  assert.deepEqual(detectMobileBrowserEnv(desktopChromeUA), {
    isMobile: false,
    isIOS: false,
    isInAppBrowser: false,
    inAppName: null,
  });

  const authDomain = 'dulcet-buffer-15v9p.firebaseapp.com';
  // Never fall back to signInWithRedirect on cross-origin hosts (Cloud Run / GitHub Pages)
  assert.equal(
    shouldFallbackToRedirect(
      { code: 'auth/popup-blocked' },
      false,
      androidChromeUA,
      'user.github.io',
      authDomain,
    ),
    false,
  );
  // Never fall back to signInWithRedirect inside Zalo/WebView or iOS Safari even on same-origin
  assert.equal(
    shouldFallbackToRedirect({ code: 'auth/popup-blocked' }, false, zaloUA, authDomain, authDomain),
    false,
  );
  assert.equal(
    shouldFallbackToRedirect(
      { code: 'auth/popup-blocked' },
      false,
      iosSafariUA,
      authDomain,
      authDomain,
    ),
    false,
  );
  assert.equal(
    shouldFallbackToRedirect(
      { code: 'auth/popup-blocked' },
      false,
      androidWebViewUA,
      authDomain,
      authDomain,
    ),
    false,
  );
  // Allow redirect fallback ONLY when same-origin with authDomain on standard Chrome
  assert.equal(
    shouldFallbackToRedirect(
      { code: 'auth/popup-blocked' },
      false,
      androidChromeUA,
      authDomain,
      authDomain,
    ),
    true,
  );
  assert.equal(
    shouldFallbackToRedirect(
      { code: 'auth/popup-blocked' },
      false,
      desktopChromeUA,
      authDomain,
      authDomain,
    ),
    true,
  );
});
