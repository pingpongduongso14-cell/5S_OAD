import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_MAILTO_URL_LENGTH,
  MAX_WEBMAIL_URL_LENGTH,
  buildGmailComposeUrl,
  buildMailtoUrl,
  buildOutlookWebComposeUrl,
  isMailtoBodyTruncated,
  type FeedbackEmailDraft,
} from './feedbackLogic';
import {
  GMAIL_SEND_ENDPOINT,
  GmailSendError,
  buildGmailRawMessage,
  encodeMimeHeaderUtf8,
  mapGmailApiError,
  parseDataUrlImage,
  sendEmailViaGmailApi,
  toBase64Url,
} from './gmailSender';

function decodeBase64Url(input: string): string {
  const base64 = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = base64.length % 4 === 0 ? '' : '='.repeat(4 - (base64.length % 4));
  return Buffer.from(base64 + pad, 'base64').toString('utf8');
}

test('encodeMimeHeaderUtf8 encodes Vietnamese subjects with RFC 2047 UTF-8 Base64 and strips CRLF', () => {
  const ascii = encodeMimeHeaderUtf8('[5S_OAD] Report 01\r\nBcc: evil@example.com');
  assert.equal(ascii.includes('\r'), false);
  assert.equal(ascii.includes('\n'), false);
  assert.equal(ascii, '[5S_OAD] Report 01 Bcc: evil@example.com');

  const vietnamese = encodeMimeHeaderUtf8('[5S_OAD][Khẩn cấp] Phản ánh 5S — Tầng 2: Tủ hóa chất');
  assert.ok(vietnamese.includes('=?UTF-8?B?'));
  // Reconstruct all encoded words back to original UTF-8 text
  const decoded = vietnamese
    .split(/\r\n /)
    .map((word) => {
      const m = /^=\?UTF-8\?B\?([A-Za-z0-9+/=]+)\?=$/.exec(word);
      assert.ok(m, `Expected RFC 2047 encoded-word, got: ${word}`);
      return Buffer.from(m[1], 'base64');
    });
  assert.equal(
    Buffer.concat(decoded).toString('utf8'),
    '[5S_OAD][Khẩn cấp] Phản ánh 5S — Tầng 2: Tủ hóa chất',
  );
});

test('buildGmailRawMessage produces valid URL-safe base64 RFC 2822 UTF-8 text message', () => {
  const draft: FeedbackEmailDraft = {
    to: 'VuTha@case-smq.vn',
    cc: 'giam.sat@case-smq.vn, qa@case-smq.vn',
    subject: '[5S_OAD][Kiến nghị 5S] Cải tiến quy trình — KV-01',
    body: 'Kính gửi Trưởng phòng,\n\nĐề xuất cải tiến quy trình kiểm tra 5S hàng ngày.\nTrân trọng.',
  };

  const built = buildGmailRawMessage(draft);
  assert.deepEqual(built.to, ['vutha@case-smq.vn']);
  assert.deepEqual(built.cc, ['giam.sat@case-smq.vn', 'qa@case-smq.vn']);
  assert.equal(built.attachmentCount, 0);
  assert.equal(/[+/=]/.test(built.raw), false, 'raw must be URL-safe base64 without +, /, or =');

  const decodedMime = decodeBase64Url(built.raw);
  assert.match(decodedMime, /^To: vutha@case-smq\.vn\r\n/);
  assert.match(decodedMime, /\r\nCc: giam\.sat@case-smq\.vn, qa@case-smq\.vn\r\n/);
  assert.match(decodedMime, /\r\nContent-Type: text\/plain; charset="UTF-8"\r\n/);
  const bodyPartBase64 = decodedMime.split('\r\n\r\n')[1].replace(/\r\n/g, '');
  assert.equal(
    Buffer.from(bodyPartBase64, 'base64').toString('utf8'),
    'Kính gửi Trưởng phòng,\r\n\r\nĐề xuất cải tiến quy trình kiểm tra 5S hàng ngày.\r\nTrân trọng.',
  );
});

test('buildGmailRawMessage creates multipart/mixed MIME when valid image data URLs are attached', () => {
  const sampleJpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/';
  const samplePng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

  assert.equal(parseDataUrlImage('javascript:alert(1)', 0), null);
  assert.equal(parseDataUrlImage('https://example.com/photo.jpg', 0), null);
  const parsedJpeg = parseDataUrlImage(sampleJpeg, 0);
  assert.equal(parsedJpeg?.mimeType, 'image/jpeg');
  assert.equal(parsedJpeg?.filename, 'hinh-anh-5s-1.jpg');

  const built = buildGmailRawMessage(
    {
      to: 'vutha@case-smq.vn',
      cc: '',
      subject: '[5S_OAD] Phản ánh có hình ảnh',
      body: 'Đính kèm 2 ảnh hiện trường.',
    },
    {
      attachments: [sampleJpeg, 'https://ignored.example/x.jpg', samplePng],
      boundary: 'test_boundary_5s',
    },
  );

  assert.equal(built.attachmentCount, 2);
  const decodedMime = decodeBase64Url(built.raw);
  assert.match(decodedMime, /Content-Type: multipart\/mixed; boundary="test_boundary_5s"/);
  assert.match(decodedMime, /Content-Disposition: attachment; filename="hinh-anh-5s-1\.jpg"/);
  assert.match(decodedMime, /Content-Disposition: attachment; filename="hinh-anh-5s-2\.png"/);
  assert.ok(decodedMime.endsWith('--test_boundary_5s--'));
});

test('buildGmailRawMessage rejects invalid recipients and header injection attempts', () => {
  assert.throws(
    () =>
      buildGmailRawMessage({
        to: 'not-an-email',
        cc: '',
        subject: 'Test',
        body: 'Test',
      }),
    (err: unknown) => err instanceof GmailSendError && err.code === 'INVALID_RECIPIENT',
  );

  assert.throws(
    () =>
      buildGmailRawMessage({
        to: 'vutha@case-smq.vn',
        cc: 'bad-cc-address',
        subject: 'Test',
        body: 'Test',
      }),
    (err: unknown) => err instanceof GmailSendError && err.code === 'INVALID_RECIPIENT',
  );
});

test('sendEmailViaGmailApi sends Bearer-authenticated POST and maps error codes cleanly', async () => {
  let capturedUrl = '';
  let capturedHeaders: Record<string, string> = {};
  let capturedBody = '';

  const okFetch: typeof fetch = async (input, init) => {
    capturedUrl = String(input);
    capturedHeaders = (init?.headers ?? {}) as Record<string, string>;
    capturedBody = String(init?.body ?? '');
    return new Response(JSON.stringify({ id: 'msg_12345', threadId: 'thr_67890' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  const res = await sendEmailViaGmailApi(
    'mock-access-token',
    {
      to: 'vutha@case-smq.vn',
      cc: '',
      subject: '[5S_OAD] Test gửi Gmail',
      body: 'Nội dung kiểm thử.',
    },
    { fetchImpl: okFetch },
  );

  assert.equal(capturedUrl, GMAIL_SEND_ENDPOINT);
  assert.equal(capturedHeaders.Authorization, 'Bearer mock-access-token');
  assert.ok(JSON.parse(capturedBody).raw.length > 20);
  assert.equal(res.messageId, 'msg_12345');
  assert.equal(res.threadId, 'thr_67890');

  const authErr = mapGmailApiError(
    401,
    JSON.stringify({ error: { message: 'Invalid Credentials', status: 'UNAUTHENTICATED' } }),
  );
  assert.equal(authErr.code, 'AUTH_EXPIRED');

  const scopeErr = mapGmailApiError(
    403,
    JSON.stringify({
      error: { message: 'Request had insufficient authentication scopes.', status: 'PERMISSION_DENIED' },
    }),
  );
  assert.equal(scopeErr.code, 'INSUFFICIENT_SCOPE');

  const quotaErr = mapGmailApiError(429, JSON.stringify({ error: { message: 'rateLimitExceeded' } }));
  assert.equal(quotaErr.code, 'QUOTA_EXCEEDED');

  assert.equal(toBase64Url('ab+c/d=='), 'ab-c_d');
});

test('buildMailtoUrl, buildGmailComposeUrl, and buildOutlookWebComposeUrl cap oversized Vietnamese drafts safely', () => {
  const longBody = 'Đề xuất cải tiến quy trình vệ sinh 5S khu vực phòng thí nghiệm hóa lý. '.repeat(60);
  const longDraft: FeedbackEmailDraft = {
    to: 'vutha@case-smq.vn',
    cc: 'giam.sat@case-smq.vn',
    subject: '[5S_OAD][Kiến nghị 5S] Đề xuất cải tiến toàn diện khu vực phòng thí nghiệm',
    body: longBody,
  };

  assert.equal(isMailtoBodyTruncated(longDraft), true);
  const mailtoUrl = buildMailtoUrl(longDraft);
  assert.ok(
    mailtoUrl.length <= MAX_MAILTO_URL_LENGTH,
    `mailto URL length ${mailtoUrl.length} exceeded ${MAX_MAILTO_URL_LENGTH}`,
  );
  assert.ok(mailtoUrl.startsWith('mailto:vutha%40case-smq.vn?'));

  const gmailUrl = buildGmailComposeUrl(longDraft);
  assert.ok(
    gmailUrl.length <= MAX_WEBMAIL_URL_LENGTH,
    `Gmail web URL length ${gmailUrl.length} exceeded ${MAX_WEBMAIL_URL_LENGTH}`,
  );
  assert.ok(gmailUrl.startsWith('https://mail.google.com/mail/?view=cm&fs=1&to=vutha%40case-smq.vn'));

  const outlookUrl = buildOutlookWebComposeUrl(longDraft);
  assert.ok(
    outlookUrl.length <= MAX_WEBMAIL_URL_LENGTH,
    `Outlook web URL length ${outlookUrl.length} exceeded ${MAX_WEBMAIL_URL_LENGTH}`,
  );
  assert.ok(outlookUrl.startsWith('https://outlook.office.com/mail/deeplink/compose?to=vutha%40case-smq.vn'));
});
