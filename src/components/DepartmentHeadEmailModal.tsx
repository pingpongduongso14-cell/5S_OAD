import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  Mail,
  Paperclip,
  RefreshCw,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  buildGmailComposeUrl,
  buildMailtoUrl,
  buildOutlookWebComposeUrl,
  isMailtoBodyTruncated,
  parseEmailList,
  type FeedbackEmailDraft,
} from '../utils/feedbackLogic';
import {
  GmailSendError,
  parseDataUrlImage,
  sendEmailViaGmailApi,
  type GmailSendResult,
} from '../utils/gmailSender';
import {
  clearGmailAccessToken,
  getGmailAccessToken,
  getGmailSenderEmail,
  signInForGmailSend,
} from '../utils/googleAuth';
import { GoogleSignInButton } from './GoogleSignInButton';

const EMAIL_SIMPLE_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface DepartmentHeadEmailModalProps {
  kind: 'feedback' | 'proposal';
  draft: FeedbackEmailDraft;
  attachments?: string[];
  onChangeDraft: (updater: (prev: FeedbackEmailDraft | null) => FeedbackEmailDraft | null) => void;
  onClose: () => void;
  onSentSuccess?: (result: GmailSendResult) => void;
}

type ModalStep = 'compose' | 'confirm' | 'sent';

function formatAuthPopupError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Cửa sổ đăng nhập Google đã được đóng trước khi hoàn tất. Vui lòng thử kết nối lại.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Trình duyệt đang chặn cửa sổ bật lên (Popup). Vui lòng cho phép cửa sổ bật lên cho trang này rồi thử lại, hoặc dùng nút Mở Gmail Web / Sao chép nội dung.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Không thể kết nối mạng khi đăng nhập Google. Vui lòng kiểm tra kết nối Internet.';
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return 'Không thể kết nối tài khoản Gmail. Vui lòng thử lại hoặc sử dụng phương thức gửi thay thế bên dưới.';
}

export function DepartmentHeadEmailModal({
  kind,
  draft,
  attachments = [],
  onChangeDraft,
  onClose,
  onSentSuccess,
}: DepartmentHeadEmailModalProps) {
  const [step, setStep] = useState<ModalStep>('compose');
  const [copiedDraft, setCopiedDraft] = useState(false);
  const [fallbackNotice, setFallbackNotice] = useState('');

  // Attachment selection (only valid base64 image data URLs can be attached to MIME email)
  const attachableImages = useMemo(
    () => attachments.filter((src, idx) => parseDataUrlImage(src, idx) !== null),
    [attachments],
  );
  const [includeAttachments, setIncludeAttachments] = useState(attachableImages.length > 0);

  // In-memory Gmail OAuth state
  const [gmailToken, setGmailToken] = useState<string | null>(() => getGmailAccessToken());
  const [gmailSenderEmail, setGmailSenderEmail] = useState<string | null>(() =>
    getGmailSenderEmail(),
  );
  const [connectingGmail, setConnectingGmail] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [sendError, setSendError] = useState('');
  const [needsReconnect, setNeedsReconnect] = useState(false);
  const [sentResult, setSentResult] = useState<{
    result: GmailSendResult;
    sentAt: string;
    senderEmail: string | null;
  } | null>(null);

  // Escape key closes modal when not actively sending
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !sendingEmail && !connectingGmail) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sendingEmail, connectingGmail, onClose]);

  const recipientValidation = useMemo(() => {
    const toList = parseEmailList(draft.to);
    if (toList.length === 0) {
      return {
        valid: false,
        error: 'Vui lòng nhập địa chỉ email Trưởng phòng hợp lệ trước khi gửi.',
      };
    }
    for (const addr of toList) {
      if (!EMAIL_SIMPLE_PATTERN.test(addr)) {
        return {
          valid: false,
          error: `Địa chỉ email người nhận "${addr}" không đúng định dạng.`,
        };
      }
    }
    const ccList = parseEmailList(draft.cc);
    for (const addr of ccList) {
      if (!EMAIL_SIMPLE_PATTERN.test(addr)) {
        return {
          valid: false,
          error: `Địa chỉ email CC "${addr}" không đúng định dạng.`,
        };
      }
    }
    if (!draft.subject.trim()) {
      return {
        valid: false,
        error: 'Vui lòng nhập tiêu đề email trước khi gửi.',
      };
    }
    if (!draft.body.trim()) {
      return {
        valid: false,
        error: 'Nội dung email đang trống. Vui lòng nhập nội dung trước khi gửi.',
      };
    }
    return { valid: true, error: '' };
  }, [draft.to, draft.cc, draft.subject, draft.body]);

  const mailtoTruncated = useMemo(() => isMailtoBodyTruncated(draft), [draft]);

  const buildPlainClipboardText = () =>
    [
      `Đến: ${draft.to}`,
      draft.cc.trim() ? `CC: ${draft.cc.trim()}` : '',
      `Tiêu đề: ${draft.subject}`,
      '',
      draft.body,
    ]
      .filter(Boolean)
      .join('\n');

  const handleCopyEmailDraft = async () => {
    try {
      await navigator.clipboard.writeText(buildPlainClipboardText());
      setCopiedDraft(true);
      setTimeout(() => setCopiedDraft(false), 2500);
    } catch {
      setFallbackNotice('Trình duyệt không hỗ trợ tự động sao chép. Vui lòng bôi đen và sao chép nội dung bên trên.');
    }
  };

  const handleFallbackMailtoClick = () => {
    if (mailtoTruncated) {
      void navigator.clipboard
        ?.writeText(buildPlainClipboardText())
        .then(() => {
          setFallbackNotice(
            'Vì nội dung khá dài so với giới hạn liên kết mailto, hệ thống đã tự động sao chép toàn bộ nội dung vào bộ nhớ tạm để bạn dán (Ctrl+V) nếu cần.',
          );
        })
        .catch(() => {
          setFallbackNotice(
            'Nếu ứng dụng Mail không tự mở trên thiết bị này, hãy dùng nút "Gửi trực tiếp qua Gmail" hoặc "Sao chép nội dung".',
          );
        });
    } else {
      setFallbackNotice(
        'Đang mở ứng dụng Email mặc định trên thiết bị. Nếu không thấy cửa sổ soạn thư bật lên, hãy dùng "Gửi trực tiếp qua Gmail" ở trên.',
      );
    }
  };

  const handleConnectGmail = async (forceConsent = false) => {
    setConnectingGmail(true);
    setSendError('');
    setNeedsReconnect(false);
    try {
      const res = await signInForGmailSend({ forceConsent });
      setGmailToken(res.accessToken);
      setGmailSenderEmail(res.senderEmail);
    } catch (err) {
      setSendError(formatAuthPopupError(err));
    } finally {
      setConnectingGmail(false);
    }
  };

  const handleOpenConfirmStep = () => {
    if (!recipientValidation.valid) return;
    setSendError('');
    setNeedsReconnect(false);
    // Refresh latest in-memory token before showing confirmation
    setGmailToken(getGmailAccessToken());
    setGmailSenderEmail(getGmailSenderEmail());
    setStep('confirm');
  };

  const handleConfirmSendViaGmail = async () => {
    if (!recipientValidation.valid || sendingEmail) return;

    const token = gmailToken || getGmailAccessToken();
    if (!token) {
      setNeedsReconnect(true);
      setSendError('Vui lòng kết nối tài khoản Gmail trước khi xác nhận gửi.');
      return;
    }

    setSendingEmail(true);
    setSendError('');
    setNeedsReconnect(false);

    try {
      const result = await sendEmailViaGmailApi(token, draft, {
        attachments: includeAttachments ? attachableImages : [],
      });
      const sentAt = new Date().toLocaleString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
      setSentResult({
        result,
        sentAt,
        senderEmail: gmailSenderEmail || getGmailSenderEmail(),
      });
      setStep('sent');
      onSentSuccess?.(result);
    } catch (err) {
      if (err instanceof GmailSendError) {
        if (err.code === 'AUTH_EXPIRED' || err.code === 'INSUFFICIENT_SCOPE') {
          clearGmailAccessToken();
          setGmailToken(null);
          setGmailSenderEmail(null);
          setNeedsReconnect(true);
        }
        setSendError(err.message);
      } else {
        setSendError(
          err instanceof Error
            ? err.message
            : 'Đã xảy ra lỗi khi gửi email qua Gmail. Vui lòng thử lại.',
        );
      }
    } finally {
      setSendingEmail(false);
    }
  };

  const modalTitle =
    kind === 'proposal'
      ? 'Gửi toàn bộ nội dung kiến nghị đến Trưởng phòng'
      : 'Gửi nội dung phản ánh đến Trưởng phòng';
  const bodyFieldLabel =
    kind === 'proposal' ? 'Toàn bộ nội dung kiến nghị' : 'Nội dung phản ánh';
  const idPrefix = kind === 'proposal' ? 'prop-mail' : 'fb-mail';
  const selectedAttachmentCount = includeAttachments ? attachableImages.length : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/55"
      onClick={() => {
        if (!sendingEmail && !connectingGmail) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${idPrefix}-modal-title`}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[92dvh] flex flex-col bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                step === 'sent'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-teal-50 text-teal-700 border-teal-200'
              }`}
            >
              {step === 'sent' ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : (
                <Mail className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <h2
                id={`${idPrefix}-modal-title`}
                className="text-sm sm:text-base font-bold text-slate-900 leading-snug"
              >
                {step === 'sent'
                  ? 'Đã gửi email đến Trưởng phòng'
                  : step === 'confirm'
                    ? 'Xác nhận gửi email qua Gmail'
                    : modalTitle}
              </h2>
              <p className="text-xs text-slate-500">
                {step === 'sent'
                  ? 'Thư đã được gửi đi trực tiếp từ tài khoản Gmail của bạn'
                  : step === 'confirm'
                    ? 'Vui lòng kiểm tra kỹ thông tin người nhận và nội dung trước khi gửi'
                    : 'Gửi trực tiếp qua Gmail ngay trong ứng dụng hoặc mở Outlook / Mail / Gmail Web'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={sendingEmail || connectingGmail}
            onClick={onClose}
            aria-label="Đóng hộp thoại gửi email"
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* STEP 1: COMPOSE / EDIT DRAFT */}
        {step === 'compose' && (
          <>
            <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-3.5">
              {/* Gmail Connection Status Banner */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <ShieldCheck
                    className={`w-4 h-4 shrink-0 ${
                      gmailToken ? 'text-emerald-600' : 'text-teal-700'
                    }`}
                  />
                  {gmailToken ? (
                    <span className="text-slate-700 truncate">
                      Đã kết nối Gmail:{' '}
                      <strong className="font-mono text-slate-900">
                        {gmailSenderEmail || 'Tài khoản Google'}
                      </strong>
                    </span>
                  ) : (
                    <span className="text-slate-600">
                      Nhấn <strong>Gửi trực tiếp qua Gmail</strong> để gửi ngay mà không cần cài phần mềm Mail.
                    </span>
                  )}
                </div>
                {gmailToken && (
                  <button
                    type="button"
                    disabled={connectingGmail}
                    onClick={() => void handleConnectGmail(true)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-900 shrink-0 self-start sm:self-auto"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${connectingGmail ? 'animate-spin' : ''}`} />
                    Đổi tài khoản
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor={`${idPrefix}-draft-to`}
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Đến (Email Trưởng phòng) <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id={`${idPrefix}-draft-to`}
                    type="email"
                    value={draft.to}
                    onChange={(e) =>
                      onChangeDraft((prev) => (prev ? { ...prev, to: e.target.value } : prev))
                    }
                    placeholder="vutha@case-smq.vn"
                    className="w-full px-3 py-2 font-mono text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>

                <div>
                  <label
                    htmlFor={`${idPrefix}-draft-cc`}
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    CC (tùy chọn, ngăn cách bằng dấu phẩy)
                  </label>
                  <input
                    id={`${idPrefix}-draft-cc`}
                    type="text"
                    value={draft.cc}
                    onChange={(e) =>
                      onChangeDraft((prev) => (prev ? { ...prev, cc: e.target.value } : prev))
                    }
                    placeholder="giam.sat@case-smq.vn"
                    className="w-full px-3 py-2 font-mono text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor={`${idPrefix}-draft-subject`}
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Tiêu đề email <span className="text-rose-600">*</span>
                </label>
                <input
                  id={`${idPrefix}-draft-subject`}
                  type="text"
                  value={draft.subject}
                  onChange={(e) =>
                    onChangeDraft((prev) => (prev ? { ...prev, subject: e.target.value } : prev))
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div>
                <label
                  htmlFor={`${idPrefix}-draft-body`}
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  {bodyFieldLabel} <span className="text-rose-600">*</span>
                </label>
                <textarea
                  id={`${idPrefix}-draft-body`}
                  rows={8}
                  value={draft.body}
                  onChange={(e) =>
                    onChangeDraft((prev) => (prev ? { ...prev, body: e.target.value } : prev))
                  }
                  className="w-full px-3 py-2 text-xs font-mono leading-relaxed border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 resize-y"
                />
              </div>

              {/* Optional image attachments for direct Gmail send */}
              {attachableImages.length > 0 && (
                <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 space-y-2.5">
                  <label className="flex items-start gap-2.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={includeAttachments}
                      onChange={(e) => setIncludeAttachments(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-400 text-teal-700 focus:ring-teal-600"
                    />
                    <span className="text-xs text-slate-700">
                      <span className="font-semibold text-slate-900 inline-flex items-center gap-1">
                        <Paperclip className="w-3.5 h-3.5 text-teal-700" />
                        Đính kèm {attachableImages.length} hình ảnh hiện trường vào email Gmail
                      </span>
                      <span className="block text-[11px] text-slate-500 mt-0.5">
                        Ảnh sẽ được đính kèm trực tiếp khi dùng nút &ldquo;Gửi trực tiếp qua Gmail&rdquo;.
                      </span>
                    </span>
                  </label>
                  {includeAttachments && (
                    <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                      {attachableImages.map((src, idx) => (
                        <div
                          key={`email-att-${idx}`}
                          className="relative h-14 w-18 shrink-0 rounded-md border border-slate-200 overflow-hidden bg-white"
                        >
                          <img
                            src={src}
                            alt={`Ảnh đính kèm ${idx + 1}`}
                            className="h-full w-full object-cover"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {!recipientValidation.valid && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{recipientValidation.error}</span>
                </div>
              )}

              {sendError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{sendError}</span>
                </div>
              )}

              {fallbackNotice && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                  <span>{fallbackNotice}</span>
                </div>
              )}
            </div>

            {/* Footer Actions */}
            <div className="shrink-0 px-4 sm:px-5 py-3.5 border-t border-slate-200 bg-slate-50/80 space-y-2.5">
              {/* Primary Row */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <button
                  type="button"
                  disabled={!recipientValidation.valid}
                  onClick={handleOpenConfirmStep}
                  className="order-1 sm:order-2 w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 transition-colors shadow-xs"
                >
                  <Send className="w-4 h-4" />
                  Gửi trực tiếp qua Gmail
                </button>

                <div className="order-2 sm:order-1 grid grid-cols-2 sm:flex sm:items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyEmailDraft()}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
                  >
                    {copiedDraft ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span className="truncate">Đã sao chép</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">Sao chép</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 sm:border-transparent sm:bg-transparent sm:text-slate-600 rounded-lg hover:bg-slate-100 sm:hover:bg-transparent hover:text-slate-900 text-center transition-colors"
                  >
                    Đóng
                  </button>
                </div>
              </div>

              {/* Secondary Fallback Row for Desktop Mail / Outlook / Gmail Web */}
              {recipientValidation.valid && (
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/80 text-[11px]">
                  <span className="text-slate-500 font-medium">Hoặc mở ứng dụng khác:</span>
                  <a
                    href={buildGmailComposeUrl(draft)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 font-semibold text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-100 transition-colors"
                  >
                    <ExternalLink className="w-3 h-3" />
                    Gmail Web
                  </a>
                  <a
                    href={buildOutlookWebComposeUrl(draft)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 font-semibold text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-100 transition-colors"
                  >
                    <ExternalLink className="w-3 h-3" />
                    Outlook Web
                  </a>
                  <a
                    href={buildMailtoUrl(draft)}
                    onClick={handleFallbackMailtoClick}
                    className="inline-flex items-center gap-1 px-2.5 py-1 font-semibold text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-100 transition-colors"
                  >
                    <Mail className="w-3 h-3" />
                    Ứng dụng Mail trên máy
                  </a>
                </div>
              )}
            </div>
          </>
        )}

        {/* STEP 2: MANDATORY EXPLICIT CONFIRMATION BEFORE CALLING GMAIL API */}
        {step === 'confirm' && (
          <>
            <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
              <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-4 space-y-2.5">
                <p className="text-xs font-semibold uppercase tracking-wide text-teal-800">
                  Tóm tắt email sắp gửi đi
                </p>
                <dl className="grid grid-cols-1 sm:grid-cols-[120px_1fr] gap-y-2 gap-x-3 text-xs">
                  <dt className="font-semibold text-slate-600">Người nhận:</dt>
                  <dd className="font-mono font-semibold text-slate-900 break-all">{draft.to}</dd>

                  {draft.cc.trim() && (
                    <>
                      <dt className="font-semibold text-slate-600">CC:</dt>
                      <dd className="font-mono text-slate-800 break-all">{draft.cc}</dd>
                    </>
                  )}

                  <dt className="font-semibold text-slate-600">Tiêu đề:</dt>
                  <dd className="font-medium text-slate-900">{draft.subject}</dd>

                  <dt className="font-semibold text-slate-600">Đính kèm:</dt>
                  <dd className="text-slate-800 inline-flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-slate-500" />
                    {selectedAttachmentCount > 0
                      ? `${selectedAttachmentCount} hình ảnh hiện trường`
                      : 'Không đính kèm hình ảnh'}
                  </dd>

                  <dt className="font-semibold text-slate-600">Gửi từ Gmail:</dt>
                  <dd className="font-mono text-slate-900">
                    {gmailToken ? (
                      <span className="text-emerald-700 font-semibold">
                        {gmailSenderEmail || 'Đã kết nối tài khoản Google'}
                      </span>
                    ) : (
                      <span className="text-amber-700 font-sans font-medium">
                        Chưa kết nối — vui lòng đăng nhập Google bên dưới
                      </span>
                    )}
                  </dd>
                </dl>
              </div>

              {/* Connect Gmail Step if no active in-memory token */}
              {(!gmailToken || needsReconnect) && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-slate-900">
                      {needsReconnect ? 'Kết nối lại tài khoản Gmail' : 'Kết nối tài khoản Gmail để gửi thư'}
                    </p>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Ứng dụng chỉ sử dụng quyền gửi thư Gmail khi bạn xác nhận ở bước này và không lưu mã truy cập trên thiết bị.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <GoogleSignInButton
                      onClick={() => void handleConnectGmail(needsReconnect)}
                      disabled={connectingGmail}
                      label={
                        connectingGmail
                          ? 'Đang kết nối Gmail...'
                          : needsReconnect
                            ? 'Kết nối lại Gmail'
                            : 'Đăng nhập Google để kết nối Gmail'
                      }
                    />
                  </div>
                </div>
              )}

              {sendError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{sendError}</span>
                </div>
              )}

              {/* Preview snippet */}
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <p className="text-[11px] font-semibold text-slate-500 mb-1.5">
                  Xem trước nội dung thư
                </p>
                <pre className="whitespace-pre-wrap break-words text-xs font-mono text-slate-700 max-h-44 overflow-y-auto leading-relaxed">
                  {draft.body}
                </pre>
              </div>
            </div>

            <div className="shrink-0 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5 px-4 sm:px-5 py-3.5 border-t border-slate-200 bg-slate-50/80">
              <button
                type="button"
                disabled={sendingEmail || connectingGmail}
                onClick={() => {
                  setSendError('');
                  setStep('compose');
                }}
                className="w-full sm:w-auto px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50"
              >
                Quay lại chỉnh sửa
              </button>

              <button
                type="button"
                disabled={!gmailToken || sendingEmail || connectingGmail}
                onClick={() => void handleConfirmSendViaGmail()}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 transition-colors"
              >
                {sendingEmail ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Đang gửi email qua Gmail...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    Xác nhận gửi ngay
                  </>
                )}
              </button>
            </div>
          </>
        )}

        {/* STEP 3: SENT SUCCESS */}
        {step === 'sent' && sentResult && (
          <>
            <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-6">
              <div className="max-w-lg mx-auto text-center space-y-4">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-slate-900">
                    Email đã được gửi thành công đến Trưởng phòng!
                  </h3>
                  <p className="text-xs text-slate-600">
                    Bạn có thể xem lại thư đã gửi trong mục <strong>Đã gửi (Sent)</strong> của hộp thư Gmail.
                  </p>
                </div>

                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-left text-xs space-y-1.5">
                  <p className="text-slate-700">
                    <span className="font-semibold text-slate-600">Đến:</span>{' '}
                    <span className="font-mono font-semibold text-slate-900">
                      {sentResult.result.to.join(', ')}
                    </span>
                  </p>
                  {sentResult.result.cc.length > 0 && (
                    <p className="text-slate-700">
                      <span className="font-semibold text-slate-600">CC:</span>{' '}
                      <span className="font-mono text-slate-900">
                        {sentResult.result.cc.join(', ')}
                      </span>
                    </p>
                  )}
                  {sentResult.senderEmail && (
                    <p className="text-slate-700">
                      <span className="font-semibold text-slate-600">Gửi từ:</span>{' '}
                      <span className="font-mono text-slate-900">{sentResult.senderEmail}</span>
                    </p>
                  )}
                  <p className="text-slate-700">
                    <span className="font-semibold text-slate-600">Đính kèm:</span>{' '}
                    {sentResult.result.attachmentCount > 0
                      ? `${sentResult.result.attachmentCount} hình ảnh hiện trường`
                      : 'Không có tệp đính kèm'}
                  </p>
                  <p className="text-slate-700">
                    <span className="font-semibold text-slate-600">Thời gian gửi:</span>{' '}
                    {sentResult.sentAt}
                  </p>
                </div>
              </div>
            </div>

            <div className="shrink-0 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 px-4 sm:px-5 py-3.5 border-t border-slate-200 bg-slate-50/80">
              <button
                type="button"
                onClick={() => {
                  setStep('compose');
                  setSendError('');
                }}
                className="w-full sm:w-auto px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Gửi cho người nhận khác
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-full sm:w-auto px-5 py-2 text-xs sm:text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800"
              >
                Hoàn tất
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
