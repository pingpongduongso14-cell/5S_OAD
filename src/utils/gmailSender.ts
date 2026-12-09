import { parseEmailList, type FeedbackEmailDraft } from './feedbackLogic';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SAFE_DATA_URL_IMAGE_PATTERN = /^data:(image\/(?:jpeg|jpg|png|webp|gif));base64,([A-Za-z0-9+/=\s]+)$/i;

export const GMAIL_SEND_ENDPOINT =
  'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';

export interface ParsedImageAttachment {
  mimeType: string;
  extension: string;
  base64Data: string;
  filename: string;
}

export type GmailSendErrorCode =
  | 'INVALID_RECIPIENT'
  | 'AUTH_EXPIRED'
  | 'INSUFFICIENT_SCOPE'
  | 'QUOTA_EXCEEDED'
  | 'NETWORK_ERROR'
  | 'UNKNOWN';

export class GmailSendError extends Error {
  readonly code: GmailSendErrorCode;
  readonly httpStatus?: number;

  constructor(code: GmailSendErrorCode, message: string, httpStatus?: number) {
    super(message);
    this.name = 'GmailSendError';
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

export interface GmailSendResult {
  messageId: string;
  threadId?: string;
  to: string[];
  cc: string[];
  attachmentCount: number;
}

function stripHeaderLineBreaks(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

export function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  const CHUNK_SIZE = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    const chunk = bytes.subarray(i, Math.min(i + CHUNK_SIZE, bytes.length));
    let part = '';
    for (let j = 0; j < chunk.length; j += 1) {
      part += String.fromCharCode(chunk[j]);
    }
    binary += part;
  }
  return btoa(binary);
}

export function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  return bytesToBase64(bytes);
}

export function toBase64Url(base64: string): string {
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function utf8ToBase64Url(text: string): string {
  return toBase64Url(utf8ToBase64(text));
}

function wrapBase64Lines(base64: string, lineLength = 76): string {
  const clean = base64.replace(/\s+/g, '');
  const lines: string[] = [];
  for (let i = 0; i < clean.length; i += lineLength) {
    lines.push(clean.slice(i, i + lineLength));
  }
  return lines.join('\r\n');
}

/**
 * Encodes a MIME header value (e.g. Subject) using RFC 2047 UTF-8 Base64 when it
 * contains non-ASCII characters (such as Vietnamese diacritics), while stripping
 * any CR/LF characters to prevent header injection.
 */
export function encodeMimeHeaderUtf8(value: string): string {
  const safe = stripHeaderLineBreaks(value);
  if (!safe) return '';
  if (/^[\x20-\x7E]+$/.test(safe)) {
    return safe;
  }
  const bytes = new TextEncoder().encode(safe);
  // Split UTF-8 bytes safely along character boundaries so each encoded-word stays <= 75 chars
  const chunks: string[] = [];
  const maxBytesPerWord = 42; // 42 bytes -> 56 base64 chars + 12 wrapper chars = 68 <= 75
  let start = 0;
  while (start < bytes.length) {
    let end = Math.min(start + maxBytesPerWord, bytes.length);
    // Avoid splitting in the middle of a multi-byte UTF-8 sequence (continuation bytes: 10xxxxxx)
    while (end < bytes.length && (bytes[end] & 0xc0) === 0x80) {
      end -= 1;
    }
    if (end <= start) {
      end = Math.min(start + maxBytesPerWord, bytes.length);
    }
    chunks.push(`=?UTF-8?B?${bytesToBase64(bytes.subarray(start, end))}?=`);
    start = end;
  }
  return chunks.join('\r\n ');
}

export function parseDataUrlImage(dataUrl: string, index: number): ParsedImageAttachment | null {
  if (typeof dataUrl !== 'string') return null;
  const trimmed = dataUrl.trim();
  const match = SAFE_DATA_URL_IMAGE_PATTERN.exec(trimmed);
  if (!match) return null;
  const rawMime = match[1].toLowerCase();
  const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  const extension =
    mimeType === 'image/png'
      ? 'png'
      : mimeType === 'image/webp'
        ? 'webp'
        : mimeType === 'image/gif'
          ? 'gif'
          : 'jpg';
  const base64Data = match[2].replace(/\s+/g, '');
  if (!base64Data) return null;
  return {
    mimeType,
    extension,
    base64Data,
    filename: `hinh-anh-5s-${index + 1}.${extension}`,
  };
}

export function validateRecipientsForGmail(draft: Pick<FeedbackEmailDraft, 'to' | 'cc'>): {
  to: string[];
  cc: string[];
} {
  const toList = Array.from(new Set(parseEmailList(stripHeaderLineBreaks(draft.to || ''))));
  if (toList.length === 0) {
    throw new GmailSendError(
      'INVALID_RECIPIENT',
      'Vui lòng nhập ít nhất một địa chỉ email Trưởng phòng hợp lệ.',
    );
  }
  for (const addr of toList) {
    if (!EMAIL_PATTERN.test(addr)) {
      throw new GmailSendError(
        'INVALID_RECIPIENT',
        `Địa chỉ email người nhận "${addr}" không đúng định dạng.`,
      );
    }
  }

  const ccList = Array.from(new Set(parseEmailList(stripHeaderLineBreaks(draft.cc || ''))));
  for (const addr of ccList) {
    if (!EMAIL_PATTERN.test(addr)) {
      throw new GmailSendError(
        'INVALID_RECIPIENT',
        `Địa chỉ email CC "${addr}" không đúng định dạng.`,
      );
    }
  }

  return { to: toList, cc: ccList };
}

/**
 * Builds an RFC 2822 UTF-8 MIME message (plain text or multipart/mixed with image
 * attachments) and encodes it as URL-safe Base64 for the Gmail API `messages.send`.
 */
export function buildGmailRawMessage(
  draft: FeedbackEmailDraft,
  options: {
    attachments?: readonly string[];
    boundary?: string;
  } = {},
): {
  mimeMessage: string;
  raw: string;
  to: string[];
  cc: string[];
  attachmentCount: number;
} {
  const { to, cc } = validateRecipientsForGmail(draft);
  const subject = encodeMimeHeaderUtf8(draft.subject || 'Thông báo từ hệ thống 5S_OAD');
  const normalizedBody = (draft.body || '').replace(/\r\n/g, '\n').replace(/\n/g, '\r\n');
  const encodedBody = wrapBase64Lines(utf8ToBase64(normalizedBody));

  const parsedAttachments: ParsedImageAttachment[] = [];
  if (Array.isArray(options.attachments)) {
    for (let i = 0; i < options.attachments.length; i += 1) {
      const parsed = parseDataUrlImage(options.attachments[i], parsedAttachments.length);
      if (parsed) {
        parsedAttachments.push(parsed);
      }
    }
  }

  const headers: string[] = [`To: ${to.join(', ')}`];
  if (cc.length > 0) {
    headers.push(`Cc: ${cc.join(', ')}`);
  }
  headers.push(`Subject: ${subject}`, 'MIME-Version: 1.0');

  let mimeMessage: string;
  if (parsedAttachments.length === 0) {
    headers.push(
      'Content-Type: text/plain; charset="UTF-8"',
      'Content-Transfer-Encoding: base64',
    );
    mimeMessage = `${headers.join('\r\n')}\r\n\r\n${encodedBody}`;
  } else {
    const boundary =
      options.boundary || `5s_oad_mixed_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    headers.push(`Content-Type: multipart/mixed; boundary="${boundary}"`);

    const parts: string[] = [
      [
        `--${boundary}`,
        'Content-Type: text/plain; charset="UTF-8"',
        'Content-Transfer-Encoding: base64',
        '',
        encodedBody,
      ].join('\r\n'),
    ];

    for (const att of parsedAttachments) {
      parts.push(
        [
          `--${boundary}`,
          `Content-Type: ${att.mimeType}; name="${att.filename}"`,
          `Content-Disposition: attachment; filename="${att.filename}"`,
          'Content-Transfer-Encoding: base64',
          '',
          wrapBase64Lines(att.base64Data),
        ].join('\r\n'),
      );
    }

    parts.push(`--${boundary}--`);
    mimeMessage = `${headers.join('\r\n')}\r\n\r\n${parts.join('\r\n')}`;
  }

  return {
    mimeMessage,
    raw: utf8ToBase64Url(mimeMessage),
    to,
    cc,
    attachmentCount: parsedAttachments.length,
  };
}

export function mapGmailApiError(status: number, bodyText: string): GmailSendError {
  let apiMessage = '';
  try {
    const parsed = JSON.parse(bodyText) as {
      error?: { message?: string; status?: string; errors?: Array<{ reason?: string }> };
    };
    apiMessage = parsed.error?.message || '';
    const reason = parsed.error?.errors?.[0]?.reason || '';
    const combined = `${apiMessage} ${reason} ${parsed.error?.status || ''}`.toLowerCase();

    if (status === 401 || combined.includes('invalid credentials') || combined.includes('autherror')) {
      return new GmailSendError(
        'AUTH_EXPIRED',
        'Phiên kết nối Gmail đã hết hạn. Vui lòng nhấn "Kết nối lại Gmail" và thử gửi lại.',
        status,
      );
    }
    if (
      status === 403 &&
      (combined.includes('insufficient') ||
        combined.includes('permission_denied') ||
        combined.includes('forbidden') ||
        combined.includes('scope'))
    ) {
      return new GmailSendError(
        'INSUFFICIENT_SCOPE',
        'Tài khoản Google chưa cấp quyền gửi Gmail. Vui lòng nhấn "Kết nối lại Gmail" và tích chọn cho phép gửi thư.',
        status,
      );
    }
    if (status === 400) {
      return new GmailSendError(
        'INVALID_RECIPIENT',
        'Nội dung hoặc địa chỉ email người nhận không hợp lệ. Vui lòng kiểm tra lại trường Đến / CC.',
        status,
      );
    }
    if (status === 429 || combined.includes('ratelimit') || combined.includes('quota')) {
      return new GmailSendError(
        'QUOTA_EXCEEDED',
        'Gmail tạm thời giới hạn tốc độ gửi thư. Vui lòng thử lại sau ít phút.',
        status,
      );
    }
  } catch {
    // Non-JSON response body
  }

  if (status === 401) {
    return new GmailSendError(
      'AUTH_EXPIRED',
      'Phiên kết nối Gmail đã hết hạn. Vui lòng kết nối lại Gmail.',
      status,
    );
  }
  if (status === 403) {
    return new GmailSendError(
      'INSUFFICIENT_SCOPE',
      'Không đủ quyền gửi email qua Gmail. Vui lòng kết nối lại Gmail và cấp quyền gửi thư.',
      status,
    );
  }
  return new GmailSendError(
    'UNKNOWN',
    apiMessage
      ? `Không thể gửi email qua Gmail (${apiMessage}). Bạn có thể thử lại hoặc dùng nút Mở Gmail Web / Sao chép nội dung.`
      : `Không thể gửi email qua Gmail (mã lỗi ${status}). Vui lòng thử lại hoặc dùng phương thức thay thế bên dưới.`,
    status,
  );
}

export async function sendEmailViaGmailApi(
  accessToken: string,
  draft: FeedbackEmailDraft,
  options: {
    attachments?: readonly string[];
    fetchImpl?: typeof fetch;
  } = {},
): Promise<GmailSendResult> {
  if (!accessToken.trim()) {
    throw new GmailSendError(
      'AUTH_EXPIRED',
      'Chưa có phiên kết nối Gmail. Vui lòng kết nối tài khoản Google trước khi gửi.',
    );
  }

  const { raw, to, cc, attachmentCount } = buildGmailRawMessage(draft, {
    attachments: options.attachments,
  });

  const fetcher = options.fetchImpl ?? fetch;
  let response: Response;
  try {
    response = await fetcher(GMAIL_SEND_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ raw }),
    });
  } catch {
    throw new GmailSendError(
      'NETWORK_ERROR',
      'Không thể kết nối tới máy chủ Gmail. Vui lòng kiểm tra mạng Internet rồi thử lại.',
    );
  }

  const responseText = await response.text();
  if (!response.ok) {
    throw mapGmailApiError(response.status, responseText);
  }

  let messageId = '';
  let threadId: string | undefined;
  try {
    const json = JSON.parse(responseText) as { id?: string; threadId?: string };
    messageId = json.id || 'sent';
    threadId = json.threadId;
  } catch {
    messageId = 'sent';
  }

  return {
    messageId,
    threadId,
    to,
    cc,
    attachmentCount,
  };
}
