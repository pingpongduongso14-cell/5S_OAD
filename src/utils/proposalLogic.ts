import {
  DEFAULT_DEPARTMENT_HEAD_NAME,
  MAX_FEEDBACK_IMAGES,
  MAX_FEEDBACK_IMAGE_LENGTH,
  sanitizeFeedbackImages,
  type FeedbackEmailDraft,
  type FeedbackEmailSettings,
} from './feedbackLogic';

export type ProposalCategory =
  | 'area_change'
  | 'process_improvement'
  | 'solution_proposal'
  | 'other';

export type ProposalPriority = 'normal' | 'high' | 'urgent';

export type ProposalStatus =
  | 'submitted'
  | 'reviewing'
  | 'approved'
  | 'implemented'
  | 'rejected';

export const MAX_PROPOSAL_TITLE_LENGTH = 150;
export const MAX_PROPOSAL_TEXT_LENGTH = 1500;
export const MAX_PROPOSAL_BENEFIT_LENGTH = 800;
export const MAX_PROPOSAL_REVIEW_NOTE_LENGTH = 500;
export const MAX_PROPOSAL_AREA_TEXT_LENGTH = 300;
export const MAX_PROPOSAL_EMAIL_LENGTH = 120;

const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
const SUBMITTED_AT_PATTERN = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?)?$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const PROPOSAL_CATEGORY_META: Record<
  ProposalCategory,
  { label: string; shortLabel: string; description: string }
> = {
  area_change: {
    label: 'Đề xuất thay đổi khu vực phụ trách',
    shortLabel: 'Thay đổi KV phụ trách',
    description: 'Điều chỉnh, bàn giao hoặc bổ sung phạm vi khu vực 5S phụ trách.',
  },
  process_improvement: {
    label: 'Cải tiến quy trình thực hiện',
    shortLabel: 'Cải tiến quy trình',
    description: 'Tối ưu tần suất kiểm tra, trình tự thao tác, biểu mẫu hoặc phối hợp nhóm.',
  },
  solution_proposal: {
    label: 'Đề xuất giải pháp',
    shortLabel: 'Đề xuất giải pháp',
    description: 'Giải pháp kỹ thuật, công cụ định vị, vật tư hỗ trợ hoặc phòng ngừa tái lỗi.',
  },
  other: {
    label: 'Kiến nghị khác',
    shortLabel: 'Kiến nghị khác',
    description: 'Đề xuất về nguồn lực, đào tạo 5S, trang thiết bị hoặc hỗ trợ vận hành.',
  },
};

export const PROPOSAL_PRIORITY_META: Record<
  ProposalPriority,
  { label: string; tagClass: string }
> = {
  normal: {
    label: 'Đề xuất định kỳ',
    tagClass: 'border-slate-200 bg-slate-100 text-slate-700',
  },
  high: {
    label: 'Ưu tiên cao',
    tagClass: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  urgent: {
    label: 'Cần xem xét sớm',
    tagClass: 'border-rose-200 bg-rose-50 text-rose-800',
  },
};

export const PROPOSAL_STATUS_META: Record<
  ProposalStatus,
  { label: string; dotClass: string; textClass: string }
> = {
  submitted: {
    label: 'Mới gửi',
    dotClass: 'bg-sky-600',
    textClass: 'text-sky-700',
  },
  reviewing: {
    label: 'Đang xem xét',
    dotClass: 'bg-amber-600',
    textClass: 'text-amber-700',
  },
  approved: {
    label: 'Đã phê duyệt',
    dotClass: 'bg-teal-600',
    textClass: 'text-teal-700',
  },
  implemented: {
    label: 'Đã áp dụng',
    dotClass: 'bg-emerald-600',
    textClass: 'text-emerald-700',
  },
  rejected: {
    label: 'Chưa phù hợp',
    dotClass: 'bg-slate-400',
    textClass: 'text-slate-600',
  },
};

export interface ProposalRecord {
  id: string;
  title: string;
  category: ProposalCategory;
  priority: ProposalPriority;
  status: ProposalStatus;
  areaId: string;
  areaCode: string;
  areaName: string;
  proposedAreaChange: string;
  processImprovement: string;
  proposedSolution: string;
  expectedBenefit: string;
  reviewNote: string;
  recipientEmail: string;
  images: string[];
  submittedAt: string; // YYYY-MM-DDTHH:mm
  proposerId: string;
  proposerName: string;
  updatedBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ProposalInput {
  title: string;
  category: ProposalCategory;
  priority: ProposalPriority;
  status: ProposalStatus;
  areaId: string;
  areaCode: string;
  areaName: string;
  proposedAreaChange: string;
  processImprovement: string;
  proposedSolution: string;
  expectedBenefit: string;
  reviewNote: string;
  recipientEmail: string;
  images: string[];
  submittedAt: string;
}

export function isValidProposalCategory(val: unknown): val is ProposalCategory {
  return (
    val === 'area_change' ||
    val === 'process_improvement' ||
    val === 'solution_proposal' ||
    val === 'other'
  );
}

export function isValidProposalPriority(val: unknown): val is ProposalPriority {
  return val === 'normal' || val === 'high' || val === 'urgent';
}

export function isValidProposalStatus(val: unknown): val is ProposalStatus {
  return (
    val === 'submitted' ||
    val === 'reviewing' ||
    val === 'approved' ||
    val === 'implemented' ||
    val === 'rejected'
  );
}

export function validateProposalInput(
  input: ProposalInput,
): { ok: true; value: ProposalInput } | { ok: false; error: string } {
  const title = input.title.trim();
  const areaId = input.areaId.trim();
  const areaCode = input.areaCode.trim();
  const areaName = input.areaName.trim();
  const proposedAreaChange = input.proposedAreaChange.trim();
  const processImprovement = input.processImprovement.trim();
  const proposedSolution = input.proposedSolution.trim();
  const expectedBenefit = input.expectedBenefit.trim();
  const reviewNote = input.reviewNote.trim();
  const submittedAt = input.submittedAt.trim();
  const recipientEmail = input.recipientEmail.trim().toLowerCase();

  if (title.length < 1 || title.length > MAX_PROPOSAL_TITLE_LENGTH) {
    return {
      ok: false,
      error: `Vui lòng nhập tiêu đề kiến nghị (1–${MAX_PROPOSAL_TITLE_LENGTH} ký tự).`,
    };
  }
  if (!isValidProposalCategory(input.category)) {
    return { ok: false, error: 'Loại kiến nghị không hợp lệ.' };
  }
  if (!isValidProposalPriority(input.priority)) {
    return { ok: false, error: 'Mức độ ưu tiên kiến nghị không hợp lệ.' };
  }
  if (!isValidProposalStatus(input.status)) {
    return { ok: false, error: 'Trạng thái xử lý kiến nghị không hợp lệ.' };
  }
  if (
    !SAFE_ID_PATTERN.test(areaId) ||
    areaCode.length < 1 ||
    areaCode.length > 30 ||
    areaName.length < 1 ||
    areaName.length > 150
  ) {
    return { ok: false, error: 'Vui lòng chọn khu vực 5S liên quan hợp lệ.' };
  }
  if (!SUBMITTED_AT_PATTERN.test(submittedAt)) {
    return { ok: false, error: 'Vui lòng chọn thời gian gửi kiến nghị hợp lệ.' };
  }
  if (proposedAreaChange.length > MAX_PROPOSAL_AREA_TEXT_LENGTH) {
    return {
      ok: false,
      error: `Đề xuất thay đổi khu vực phụ trách tối đa ${MAX_PROPOSAL_AREA_TEXT_LENGTH} ký tự.`,
    };
  }
  if (processImprovement.length > MAX_PROPOSAL_TEXT_LENGTH) {
    return {
      ok: false,
      error: `Nội dung cải tiến quy trình thực hiện tối đa ${MAX_PROPOSAL_TEXT_LENGTH} ký tự.`,
    };
  }
  if (proposedSolution.length > MAX_PROPOSAL_TEXT_LENGTH) {
    return {
      ok: false,
      error: `Nội dung đề xuất giải pháp tối đa ${MAX_PROPOSAL_TEXT_LENGTH} ký tự.`,
    };
  }
  if (expectedBenefit.length > MAX_PROPOSAL_BENEFIT_LENGTH) {
    return {
      ok: false,
      error: `Hiệu quả kỳ vọng / lý do tối đa ${MAX_PROPOSAL_BENEFIT_LENGTH} ký tự.`,
    };
  }
  if (reviewNote.length > MAX_PROPOSAL_REVIEW_NOTE_LENGTH) {
    return {
      ok: false,
      error: `Ý kiến phản hồi tối đa ${MAX_PROPOSAL_REVIEW_NOTE_LENGTH} ký tự.`,
    };
  }

  if (input.category === 'area_change' && proposedAreaChange.length < 1) {
    return {
      ok: false,
      error: 'Vui lòng nhập nội dung đề xuất thay đổi khu vực phụ trách.',
    };
  }
  if (input.category === 'process_improvement' && processImprovement.length < 1) {
    return {
      ok: false,
      error: 'Vui lòng nhập nội dung cải tiến quy trình thực hiện.',
    };
  }
  if (input.category === 'solution_proposal' && proposedSolution.length < 1) {
    return {
      ok: false,
      error: 'Vui lòng nhập nội dung đề xuất giải pháp.',
    };
  }

  if (!proposedAreaChange && !processImprovement && !proposedSolution && !expectedBenefit) {
    return {
      ok: false,
      error:
        'Vui lòng nhập ít nhất một nội dung đề xuất (thay đổi khu vực phụ trách, cải tiến quy trình hoặc đề xuất giải pháp).',
    };
  }

  if (
    recipientEmail.length < 5 ||
    recipientEmail.length > MAX_PROPOSAL_EMAIL_LENGTH ||
    !EMAIL_PATTERN.test(recipientEmail)
  ) {
    return {
      ok: false,
      error: 'Vui lòng nhập địa chỉ email hợp lệ của Trưởng phòng (Google hoặc email công ty).',
    };
  }

  if (Array.isArray(input.images) && input.images.length > MAX_FEEDBACK_IMAGES) {
    return {
      ok: false,
      error: `Tối đa ${MAX_FEEDBACK_IMAGES} hình ảnh minh họa cho mỗi kiến nghị.`,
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

  return {
    ok: true,
    value: {
      title,
      category: input.category,
      priority: input.priority,
      status: input.status,
      areaId,
      areaCode,
      areaName,
      proposedAreaChange,
      processImprovement,
      proposedSolution,
      expectedBenefit,
      reviewNote,
      recipientEmail,
      images: sanitizeFeedbackImages(input.images),
      submittedAt,
    },
  };
}

function formatProposalDateTime(value: string): string {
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

export function buildProposalEmailDraft(
  proposal: Pick<
    ProposalRecord,
    | 'title'
    | 'category'
    | 'priority'
    | 'status'
    | 'areaCode'
    | 'areaName'
    | 'proposedAreaChange'
    | 'processImprovement'
    | 'proposedSolution'
    | 'expectedBenefit'
    | 'reviewNote'
    | 'recipientEmail'
    | 'images'
    | 'submittedAt'
    | 'proposerName'
  >,
  settings: Pick<FeedbackEmailSettings, 'departmentHeadName' | 'departmentHeadEmail' | 'ccEmails'>,
  appUrl = '',
): FeedbackEmailDraft {
  const to = (proposal.recipientEmail?.trim() || settings.departmentHeadEmail.trim()).toLowerCase();
  const cc = settings.ccEmails.trim();
  const recipientTitle = settings.departmentHeadName.trim() || DEFAULT_DEPARTMENT_HEAD_NAME;
  const catLabel = PROPOSAL_CATEGORY_META[proposal.category]?.label ?? proposal.category;
  const priorityLabel = PROPOSAL_PRIORITY_META[proposal.priority]?.label ?? proposal.priority;
  const statusLabel = PROPOSAL_STATUS_META[proposal.status]?.label ?? proposal.status;

  const subject = `[5S_OAD][Kiến nghị 5S] ${catLabel} — ${proposal.areaCode}: ${proposal.title}`;

  const lines: string[] = [
    `Kính gửi ${recipientTitle},`,
    '',
    'Hệ thống 5S_OAD gửi toàn bộ nội dung Kiến nghị / Đề xuất cải tiến 5S như sau:',
    '',
    `- Tiêu đề kiến nghị: ${proposal.title}`,
    `- Phân loại chính: ${catLabel}`,
    `- Mức độ ưu tiên: ${priorityLabel}`,
    `- Trạng thái: ${statusLabel}`,
    `- Khu vực liên quan: ${proposal.areaCode} — ${proposal.areaName}`,
    `- Người đề xuất: ${proposal.proposerName}`,
    `- Thời gian gửi: ${formatProposalDateTime(proposal.submittedAt)}`,
  ];

  if (proposal.proposedAreaChange.trim()) {
    lines.push('', '1. Đề xuất thay đổi khu vực phụ trách:', proposal.proposedAreaChange.trim());
  }
  if (proposal.processImprovement.trim()) {
    lines.push('', '2. Cải tiến quy trình thực hiện:', proposal.processImprovement.trim());
  }
  if (proposal.proposedSolution.trim()) {
    lines.push('', '3. Đề xuất giải pháp cụ thể:', proposal.proposedSolution.trim());
  }
  if (proposal.expectedBenefit.trim()) {
    lines.push('', '4. Hiệu quả kỳ vọng / Lý do đề xuất:', proposal.expectedBenefit.trim());
  }
  if (proposal.reviewNote.trim()) {
    lines.push('', 'Ý kiến phản hồi từ Quản trị / Trưởng phòng:', proposal.reviewNote.trim());
  }
  if (proposal.images.length > 0) {
    lines.push(
      '',
      `Tài liệu / Hình ảnh minh họa: Đã lưu ${proposal.images.length} hình ảnh đính kèm trên mục Kiến nghị 5S của hệ thống 5S_OAD.`,
    );
  }
  if (appUrl.trim()) {
    lines.push('', `Liên kết truy cập hệ thống 5S_OAD: ${appUrl.trim()}`);
  }

  lines.push('', 'Trân trọng,', `${proposal.proposerName} · Hệ thống quản lý 5S_OAD`);

  return {
    to,
    cc,
    subject,
    body: lines.join('\n'),
  };
}

export interface ProposalFilterCriteria {
  query: string;
  category: 'all' | ProposalCategory;
  status: 'all' | ProposalStatus;
  areaId: string;
}

export function filterProposalRecords(
  records: readonly ProposalRecord[],
  criteria: ProposalFilterCriteria,
): ProposalRecord[] {
  const q = criteria.query.trim().toLowerCase();
  return records.filter((item) => {
    if (criteria.category !== 'all' && item.category !== criteria.category) return false;
    if (criteria.status !== 'all' && item.status !== criteria.status) return false;
    if (criteria.areaId !== 'all' && item.areaId !== criteria.areaId) return false;
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.areaCode.toLowerCase().includes(q) ||
      item.areaName.toLowerCase().includes(q) ||
      item.proposedAreaChange.toLowerCase().includes(q) ||
      item.processImprovement.toLowerCase().includes(q) ||
      item.proposedSolution.toLowerCase().includes(q) ||
      item.expectedBenefit.toLowerCase().includes(q) ||
      item.proposerName.toLowerCase().includes(q) ||
      item.reviewNote.toLowerCase().includes(q)
    );
  });
}

export function computeProposalStats(records: readonly ProposalRecord[]) {
  let submitted = 0;
  let reviewing = 0;
  let approvedOrImplemented = 0;
  for (const item of records) {
    if (item.status === 'submitted') submitted += 1;
    else if (item.status === 'reviewing') reviewing += 1;
    else if (item.status === 'approved' || item.status === 'implemented') {
      approvedOrImplemented += 1;
    }
  }
  return {
    total: records.length,
    submitted,
    reviewing,
    approvedOrImplemented,
  };
}
