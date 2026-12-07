import test from 'node:test';
import assert from 'node:assert/strict';
import {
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

  assert.equal(shouldFallbackToRedirect({ code: 'auth/popup-blocked' }, false), true);
  assert.equal(shouldFallbackToRedirect({ code: 'auth/popup-blocked' }, true), false);
  assert.equal(shouldFallbackToRedirect({ code: 'auth/popup-closed-by-user' }, false), false);
});
