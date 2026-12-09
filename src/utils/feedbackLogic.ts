export type FeedbackSeverity = 'low' | 'medium' | 'high';
export type FeedbackStatus = 'open' | 'in_progress' | 'resolved';

export const MAX_FEEDBACK_IMAGES = 3;
export const MAX_FEEDBACK_IMAGE_LENGTH = 200_000;
export const MAX_TITLE_LENGTH = 150;
export const MAX_LAB_LENGTH = 100;
export const MAX_AREA_CODE_LENGTH = 30;
export const MAX_AREA_NAME_LENGTH = 150;
export const MAX_FLOOR_LENGTH = 60;
export const MAX_LOCATION_DETAIL_LENGTH = 150;
export const MAX_DESCRIPTION_LENGTH = 1500;
export const MAX_RESOLUTION_NOTE_LENGTH = 500;
export const MAX_EMAIL_LENGTH = 120;
export const MAX_DEPT_HEAD_NAME_LENGTH = 100;
export const MAX_CC_EMAILS_LENGTH = 300;

export const DEFAULT_DEPARTMENT_HEAD_NAME = 'Trưởng phòng';
export const DEFAULT_DEPARTMENT_HEAD_EMAIL = 'vutha@case-smq.vn';

const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
const REPORTED_AT_PATTERN = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?)?$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const FEEDBACK_SEVERITY_META: Record<
  FeedbackSeverity,
  { label: string; tagClass: string }
> = {
  low: {
    label: 'Nhắc nhở',
    tagClass: 'border-slate-200 bg-slate-100 text-slate-700',
  },
  medium: {
    label: 'Cần khắc phục',
    tagClass: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  high: {
    label: 'Khẩn cấp',
    tagClass: 'border-rose-200 bg-rose-50 text-rose-800',
  },
};

export const FEEDBACK_STATUS_META: Record<
  FeedbackStatus,
  { label: string; dotClass: string; textClass: string }
> = {
  open: {
    label: 'Mới ghi nhận',
    dotClass: 'bg-rose-600',
    textClass: 'text-rose-700',
  },
  in_progress: {
    label: 'Đang xử lý',
    dotClass: 'bg-amber-600',
    textClass: 'text-amber-700',
  },
  resolved: {
    label: 'Đã khắc phục',
    dotClass: 'bg-emerald-600',
    textClass: 'text-emerald-700',
  },
};

export const FLOOR_SUGGESTIONS = [
  'Tầng trệt (G)',
  'Tầng 1',
  'Tầng 2',
  'Tầng 3',
  'Tầng 4',
  'Tầng 5',
  'Tầng hầm (B1)',
  'Khu vực ngoài trời',
] as const;

export interface FeedbackRecord {
  id: string;
  title: string;
  lab: string;
  areaId: string;
  areaCode: string;
  areaName: string;
  floor: string;
  locationDetail: string;
  reportedAt: string; // YYYY-MM-DDTHH:mm
  description: string;
  severity: FeedbackSeverity;
  status: FeedbackStatus;
  resolutionNote: string;
  images: string[];
  notifyEmail?: string;
  reporterId: string;
  reporterName: string;
  updatedBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface FeedbackInput {
  title: string;
  lab: string;
  areaId: string;
  areaCode: string;
  areaName: string;
  floor: string;
  locationDetail: string;
  reportedAt: string;
  description: string;
  severity: FeedbackSeverity;
  status: FeedbackStatus;
  resolutionNote: string;
  images: string[];
  notifyEmail?: string;
}

export interface FeedbackEmailSettings {
  departmentHeadName: string;
  departmentHeadEmail: string;
  ccEmails: string;
  updatedBy?: string;
  updatedAt?: string;
}

export const DEFAULT_FEEDBACK_EMAIL_SETTINGS: FeedbackEmailSettings = {
  departmentHeadName: DEFAULT_DEPARTMENT_HEAD_NAME,
  departmentHeadEmail: DEFAULT_DEPARTMENT_HEAD_EMAIL,
  ccEmails: '',
};

export function getCurrentLocalDateTimeInput(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

export function formatFeedbackDateTime(value: string): string {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function sanitizeFeedbackImages(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const result: string[] = [];
  for (const item of input) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed) continue;
    if (trimmed.length > MAX_FEEDBACK_IMAGE_LENGTH) continue;
    if (
      !trimmed.startsWith('data:image/') &&
      !trimmed.startsWith('https://') &&
      !trimmed.startsWith('http://')
    ) {
      continue;
    }
    result.push(trimmed);
    if (result.length >= MAX_FEEDBACK_IMAGES) break;
  }
  return result;
}

export function validateFeedbackInput(
  input: FeedbackInput,
): { ok: true; value: FeedbackInput } | { ok: false; error: string } {
  const title = input.title.trim();
  const lab = input.lab.trim();
  const areaId = input.areaId.trim();
  const areaCode = input.areaCode.trim();
  const areaName = input.areaName.trim();
  const floor = input.floor.trim();
  const locationDetail = input.locationDetail.trim();
  const reportedAt = input.reportedAt.trim();
  const description = input.description.trim();
  const resolutionNote = input.resolutionNote.trim();

  if (title.length < 1 || title.length > MAX_TITLE_LENGTH) {
    return {
      ok: false,
      error: `Vui lòng nhập tiêu đề phản ánh (1–${MAX_TITLE_LENGTH} ký tự).`,
    };
  }
  if (lab.length < 1 || lab.length > MAX_LAB_LENGTH) {
    return {
      ok: false,
      error: `Vui lòng nhập tên Lab (1–${MAX_LAB_LENGTH} ký tự).`,
    };
  }
  if (!SAFE_ID_PATTERN.test(areaId) || areaCode.length < 1 || areaCode.length > MAX_AREA_CODE_LENGTH) {
    return { ok: false, error: 'Vui lòng chọn khu vực 5S hợp lệ.' };
  }
  if (areaName.length < 1 || areaName.length > MAX_AREA_NAME_LENGTH) {
    return { ok: false, error: 'Tên khu vực 5S không hợp lệ.' };
  }
  if (floor.length < 1 || floor.length > MAX_FLOOR_LENGTH) {
    return {
      ok: false,
      error: `Vui lòng nhập vị trí tầng (1–${MAX_FLOOR_LENGTH} ký tự).`,
    };
  }
  if (locationDetail.length > MAX_LOCATION_DETAIL_LENGTH) {
    return {
      ok: false,
      error: `Vị trí cụ thể tối đa ${MAX_LOCATION_DETAIL_LENGTH} ký tự.`,
    };
  }
  if (!REPORTED_AT_PATTERN.test(reportedAt)) {
    return { ok: false, error: 'Vui lòng chọn thời gian phản ánh hợp lệ.' };
  }
  if (description.length < 1 || description.length > MAX_DESCRIPTION_LENGTH) {
    return {
      ok: false,
      error: `Vui lòng nhập mô tả phản ánh (1–${MAX_DESCRIPTION_LENGTH} ký tự).`,
    };
  }
  if (input.severity !== 'low' && input.severity !== 'medium' && input.severity !== 'high') {
    return { ok: false, error: 'Mức độ phản ánh không hợp lệ.' };
  }
  if (
    input.status !== 'open' &&
    input.status !== 'in_progress' &&
    input.status !== 'resolved'
  ) {
    return { ok: false, error: 'Trạng thái xử lý không hợp lệ.' };
  }
  if (resolutionNote.length > MAX_RESOLUTION_NOTE_LENGTH) {
    return {
      ok: false,
      error: `Ghi chú khắc phục tối đa ${MAX_RESOLUTION_NOTE_LENGTH} ký tự.`,
    };
  }
  if (Array.isArray(input.images) && input.images.length > MAX_FEEDBACK_IMAGES) {
    return {
      ok: false,
      error: `Tối đa ${MAX_FEEDBACK_IMAGES} hình ảnh cho mỗi phản ánh.`,
    };
  }
  if (Array.isArray(input.images)) {
    for (const img of input.images) {
      if (typeof img !== 'string' || img.length > MAX_FEEDBACK_IMAGE_LENGTH) {
        return {
          ok: false,
          error: 'Dung lượng hình ảnh vượt quá giới hạn cho phép. Vui lòng chọn ảnh nhỏ hơn.',
        };
      }
    }
  }

  const notifyEmailRaw = (input.notifyEmail ?? '').trim().toLowerCase();
  if (
    notifyEmailRaw.length > 0 &&
    (notifyEmailRaw.length < 5 ||
      notifyEmailRaw.length > MAX_EMAIL_LENGTH ||
      !EMAIL_PATTERN.test(notifyEmailRaw))
  ) {
    return {
      ok: false,
      error: 'Địa chỉ email Trưởng phòng nhận thông báo không đúng định dạng.',
    };
  }

  return {
    ok: true,
    value: {
      title,
      lab,
      areaId,
      areaCode,
      areaName,
      floor,
      locationDetail,
      reportedAt,
      description,
      severity: input.severity,
      status: input.status,
      resolutionNote,
      images: sanitizeFeedbackImages(input.images),
      notifyEmail: notifyEmailRaw,
    },
  };
}

export function parseEmailList(raw: string): string[] {
  return raw
    .split(/[,;\s]+/)
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

export function validateFeedbackEmailSettings(
  input: Pick<FeedbackEmailSettings, 'departmentHeadName' | 'departmentHeadEmail' | 'ccEmails'>,
):
  | {
      ok: true;
      value: Pick<FeedbackEmailSettings, 'departmentHeadName' | 'departmentHeadEmail' | 'ccEmails'>;
    }
  | { ok: false; error: string } {
  const departmentHeadName = input.departmentHeadName.trim();
  const departmentHeadEmail = input.departmentHeadEmail.trim().toLowerCase();
  const ccList = parseEmailList(input.ccEmails);

  if (departmentHeadName.length < 1 || departmentHeadName.length > MAX_DEPT_HEAD_NAME_LENGTH) {
    return {
      ok: false,
      error: `Vui lòng nhập tên / chức danh người nhận (1–${MAX_DEPT_HEAD_NAME_LENGTH} ký tự).`,
    };
  }
  if (
    departmentHeadEmail.length < 5 ||
    departmentHeadEmail.length > MAX_EMAIL_LENGTH ||
    !EMAIL_PATTERN.test(departmentHeadEmail)
  ) {
    return {
      ok: false,
      error: 'Vui lòng nhập email công ty hợp lệ của Trưởng phòng (ví dụ: vutha@case-smq.vn).',
    };
  }
  for (const cc of ccList) {
    if (cc.length < 5 || cc.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(cc)) {
      return {
        ok: false,
        error: `Email CC "${cc}" không đúng định dạng.`,
      };
    }
  }
  const normalizedCc = Array.from(new Set(ccList)).join(', ');
  if (normalizedCc.length > MAX_CC_EMAILS_LENGTH) {
    return {
      ok: false,
      error: `Danh sách email CC tối đa ${MAX_CC_EMAILS_LENGTH} ký tự.`,
    };
  }

  return {
    ok: true,
    value: {
      departmentHeadName,
      departmentHeadEmail,
      ccEmails: normalizedCc,
    },
  };
}

export interface FeedbackEmailDraft {
  to: string;
  cc: string;
  subject: string;
  body: string;
}

export function buildDepartmentHeadEmailDraft(
  feedback: Pick<
    FeedbackRecord,
    | 'title'
    | 'lab'
    | 'areaCode'
    | 'areaName'
    | 'floor'
    | 'locationDetail'
    | 'reportedAt'
    | 'description'
    | 'severity'
    | 'status'
    | 'resolutionNote'
    | 'images'
    | 'reporterName'
    | 'notifyEmail'
  >,
  settings: Pick<FeedbackEmailSettings, 'departmentHeadName' | 'departmentHeadEmail' | 'ccEmails'>,
  appUrl = '',
): FeedbackEmailDraft {
  const to = (feedback.notifyEmail?.trim() || settings.departmentHeadEmail.trim()).toLowerCase();
  const cc = settings.ccEmails.trim();
  const recipientTitle = settings.departmentHeadName.trim() || DEFAULT_DEPARTMENT_HEAD_NAME;
  const severityLabel = FEEDBACK_SEVERITY_META[feedback.severity]?.label ?? feedback.severity;
  const statusLabel = FEEDBACK_STATUS_META[feedback.status]?.label ?? feedback.status;
  const locationLine = feedback.locationDetail.trim()
    ? `${feedback.floor} — ${feedback.locationDetail.trim()}`
    : feedback.floor;

  const subject = `[5S_OAD][${severityLabel}] Phản ánh 5S — ${feedback.lab} · ${feedback.areaCode} (${feedback.floor}): ${feedback.title}`;

  const lines: string[] = [
    `Kính gửi ${recipientTitle},`,
    '',
    'Hệ thống 5S_OAD ghi nhận một phản ánh hiện trường 5S mới với các thông tin chi tiết như sau:',
    '',
    `- Tiêu đề phản ánh: ${feedback.title}`,
    `- Mức độ: ${severityLabel}`,
    `- Trạng thái: ${statusLabel}`,
    `- Lab: ${feedback.lab}`,
    `- Khu vực 5S: ${feedback.areaCode} — ${feedback.areaName}`,
    `- Vị trí tầng: ${locationLine}`,
    `- Thời gian phản ánh: ${formatFeedbackDateTime(feedback.reportedAt)}`,
    `- Người phản ánh: ${feedback.reporterName}`,
    '',
    'Nội dung mô tả hiện trạng:',
    feedback.description.trim(),
  ];

  if (feedback.resolutionNote.trim()) {
    lines.push('', 'Ghi chú / Đề xuất khắc phục:', feedback.resolutionNote.trim());
  }

  if (feedback.images.length > 0) {
    lines.push(
      '',
      `Hình ảnh hiện trường: Đã lưu ${feedback.images.length} ảnh trên hệ thống 5S_OAD (tài khoản Quản trị / Giám sát có thể mở mục Phản ánh để xem chi tiết).`,
    );
  }

  if (appUrl.trim()) {
    lines.push('', `Liên kết truy cập hệ thống 5S_OAD: ${appUrl.trim()}`);
  }

  lines.push('', 'Trân trọng,', `${feedback.reporterName} · Hệ thống quản lý 5S_OAD`);

  return {
    to,
    cc,
    subject,
    body: lines.join('\n'),
  };
}

export const MAX_MAILTO_URL_LENGTH = 1850;
export const MAX_WEBMAIL_URL_LENGTH = 3600;

const TRUNCATED_MAIL_NOTE =
  '\n\n[Nội dung đã được rút gọn theo giới hạn liên kết email. Vui lòng dán toàn bộ từ nút "Sao chép nội dung" hoặc dùng "Gửi trực tiếp qua Gmail".]';

function fitBodyToUrlBudget(
  prefixUrl: string,
  bodyParamPrefix: string,
  body: string,
  maxUrlLength: number,
  encodeFn: (val: string) => string,
): { url: string; truncated: boolean } {
  const fullUrl = `${prefixUrl}${bodyParamPrefix}${encodeFn(body)}`;
  if (fullUrl.length <= maxUrlLength) {
    return { url: fullUrl, truncated: false };
  }

  const encodedNote = encodeFn(TRUNCATED_MAIL_NOTE);
  const availableForEncodedBody =
    maxUrlLength - prefixUrl.length - bodyParamPrefix.length - encodedNote.length;

  if (availableForEncodedBody <= 0) {
    return { url: `${prefixUrl}${bodyParamPrefix}${encodedNote}`.slice(0, maxUrlLength), truncated: true };
  }

  // Binary search max character prefix whose encoded form fits the URL length budget
  let low = 0;
  let high = body.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (encodeFn(body.slice(0, mid)).length <= availableForEncodedBody) {
      low = mid;
    } else {
      high = mid - 1;
    }
  }

  const trimmedBody = `${body.slice(0, low).trimEnd()}${TRUNCATED_MAIL_NOTE}`;
  return {
    url: `${prefixUrl}${bodyParamPrefix}${encodeFn(trimmedBody)}`,
    truncated: true,
  };
}

export function buildMailtoUrl(draft: FeedbackEmailDraft): string {
  const params: string[] = [];
  if (draft.cc.trim()) {
    params.push(`cc=${encodeURIComponent(draft.cc.trim())}`);
  }
  params.push(`subject=${encodeURIComponent(draft.subject)}`);
  const prefix = `mailto:${encodeURIComponent(draft.to.trim())}?${params.join('&')}`;
  return fitBodyToUrlBudget(prefix, '&body=', draft.body, MAX_MAILTO_URL_LENGTH, encodeURIComponent)
    .url;
}

export function isMailtoBodyTruncated(draft: FeedbackEmailDraft): boolean {
  const params: string[] = [];
  if (draft.cc.trim()) {
    params.push(`cc=${encodeURIComponent(draft.cc.trim())}`);
  }
  params.push(`subject=${encodeURIComponent(draft.subject)}`);
  const prefix = `mailto:${encodeURIComponent(draft.to.trim())}?${params.join('&')}`;
  return fitBodyToUrlBudget(prefix, '&body=', draft.body, MAX_MAILTO_URL_LENGTH, encodeURIComponent)
    .truncated;
}

export function buildGmailComposeUrl(draft: FeedbackEmailDraft): string {
  const baseParams = new URLSearchParams({
    view: 'cm',
    fs: '1',
    to: draft.to.trim(),
    su: draft.subject,
  });
  if (draft.cc.trim()) {
    baseParams.set('cc', draft.cc.trim());
  }
  const prefix = `https://mail.google.com/mail/?${baseParams.toString()}`;
  const encodeQueryVal = (val: string) => new URLSearchParams({ b: val }).toString().slice(2);
  return fitBodyToUrlBudget(prefix, '&body=', draft.body, MAX_WEBMAIL_URL_LENGTH, encodeQueryVal)
    .url;
}

export function buildOutlookWebComposeUrl(draft: FeedbackEmailDraft): string {
  const baseParams = new URLSearchParams({
    to: draft.to.trim(),
    subject: draft.subject,
  });
  if (draft.cc.trim()) {
    baseParams.set('cc', draft.cc.trim());
  }
  const prefix = `https://outlook.office.com/mail/deeplink/compose?${baseParams.toString()}`;
  const encodeQueryVal = (val: string) => new URLSearchParams({ b: val }).toString().slice(2);
  return fitBodyToUrlBudget(prefix, '&body=', draft.body, MAX_WEBMAIL_URL_LENGTH, encodeQueryVal)
    .url;
}

export interface FeedbackFilterCriteria {
  query: string;
  areaId: string;
  lab: string;
  floor: string;
  status: 'all' | FeedbackStatus;
  severity: 'all' | FeedbackSeverity;
}

export function filterFeedbackRecords(
  records: readonly FeedbackRecord[],
  criteria: FeedbackFilterCriteria,
): FeedbackRecord[] {
  const q = criteria.query.trim().toLowerCase();
  return records.filter((item) => {
    if (criteria.areaId !== 'all' && item.areaId !== criteria.areaId) return false;
    if (criteria.lab !== 'all' && item.lab.toLowerCase() !== criteria.lab.toLowerCase()) {
      return false;
    }
    if (criteria.floor !== 'all' && item.floor.toLowerCase() !== criteria.floor.toLowerCase()) {
      return false;
    }
    if (criteria.status !== 'all' && item.status !== criteria.status) return false;
    if (criteria.severity !== 'all' && item.severity !== criteria.severity) return false;
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      item.lab.toLowerCase().includes(q) ||
      item.areaCode.toLowerCase().includes(q) ||
      item.areaName.toLowerCase().includes(q) ||
      item.floor.toLowerCase().includes(q) ||
      item.locationDetail.toLowerCase().includes(q) ||
      item.reporterName.toLowerCase().includes(q) ||
      item.resolutionNote.toLowerCase().includes(q)
    );
  });
}

export function computeFeedbackStats(records: readonly FeedbackRecord[]) {
  let open = 0;
  let inProgress = 0;
  let resolved = 0;
  let highSeverityOpen = 0;
  for (const item of records) {
    if (item.status === 'open') {
      open += 1;
      if (item.severity === 'high') highSeverityOpen += 1;
    } else if (item.status === 'in_progress') {
      inProgress += 1;
      if (item.severity === 'high') highSeverityOpen += 1;
    } else if (item.status === 'resolved') {
      resolved += 1;
    }
  }
  return {
    total: records.length,
    open,
    inProgress,
    resolved,
    highSeverityOpen,
  };
}
