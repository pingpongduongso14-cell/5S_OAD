import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRightLeft,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  Lightbulb,
  Loader2,
  Mail,
  MapPin,
  Plus,
  RotateCcw,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
  Wrench,
  X,
  ZoomIn,
} from 'lucide-react';
import type { Area } from '../types/fiveS';
import {
  MAX_FEEDBACK_IMAGES,
  buildGmailComposeUrl,
  buildMailtoUrl,
  formatFeedbackDateTime,
  getCurrentLocalDateTimeInput,
  validateFeedbackEmailSettings,
  type FeedbackEmailDraft,
  type FeedbackEmailSettings,
} from '../utils/feedbackLogic';
import {
  MAX_PROPOSAL_AREA_TEXT_LENGTH,
  MAX_PROPOSAL_BENEFIT_LENGTH,
  MAX_PROPOSAL_REVIEW_NOTE_LENGTH,
  MAX_PROPOSAL_TEXT_LENGTH,
  MAX_PROPOSAL_TITLE_LENGTH,
  PROPOSAL_CATEGORY_META,
  PROPOSAL_PRIORITY_META,
  PROPOSAL_STATUS_META,
  buildProposalEmailDraft,
  computeProposalStats,
  filterProposalRecords,
  validateProposalInput,
  type ProposalCategory,
  type ProposalInput,
  type ProposalPriority,
  type ProposalRecord,
  type ProposalStatus,
} from '../utils/proposalLogic';
import { sortAreasByCode } from '../utils/fiveSLogic';
import { compressFeedbackImageFile } from '../utils/storage';

interface ProposalViewProps {
  areas: Area[];
  records: ProposalRecord[];
  loading: boolean;
  isAdmin: boolean;
  canManageProposals: boolean;
  canCreate: boolean;
  currentUserUid: string;
  currentUserName: string;
  emailSettings: FeedbackEmailSettings;
  onCreate: (input: ProposalInput) => Promise<ProposalRecord>;
  onUpdate: (proposalId: string, input: ProposalInput) => Promise<void>;
  onDelete: (proposalId: string) => Promise<void>;
  onSaveEmailSettings: (
    input: Pick<FeedbackEmailSettings, 'departmentHeadName' | 'departmentHeadEmail' | 'ccEmails'>,
  ) => Promise<void>;
}

interface LightboxState {
  images: string[];
  index: number;
  caption: string;
}

const EMAIL_SIMPLE_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const QUICK_CATEGORY_CARDS: Array<{
  category: ProposalCategory;
  title: string;
  subtitle: string;
  icon: typeof ArrowRightLeft;
}> = [
  {
    category: 'area_change',
    title: 'Thay đổi khu vực phụ trách',
    subtitle: 'Bàn giao, điều chỉnh phạm vi hoặc bổ sung nhân sự phụ trách KV.',
    icon: ArrowRightLeft,
  },
  {
    category: 'process_improvement',
    title: 'Cải tiến quy trình thực hiện',
    subtitle: 'Tối ưu tần suất kiểm tra, trình tự thao tác 5S hoặc phối hợp nhóm.',
    icon: Wrench,
  },
  {
    category: 'solution_proposal',
    title: 'Đề xuất giải pháp',
    subtitle: 'Giải pháp kỹ thuật, công cụ định vị, vật tư hỗ trợ hoặc phòng ngừa tái lỗi.',
    icon: Sparkles,
  },
];

export function ProposalView({
  areas,
  records,
  loading,
  isAdmin,
  canManageProposals,
  canCreate,
  currentUserUid,
  emailSettings,
  onCreate,
  onUpdate,
  onDelete,
  onSaveEmailSettings,
}: ProposalViewProps) {
  const sortedAreas = useMemo(() => sortAreasByCode(areas), [areas]);
  const stats = useMemo(() => computeProposalStats(records), [records]);

  // Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<'all' | ProposalCategory>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | ProposalStatus>('all');
  const [filterAreaId, setFilterAreaId] = useState('all');

  // Action feedback & modals
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<ProposalRecord | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyRecordId, setBusyRecordId] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);

  // Email draft modal state
  const [lastSubmittedProposal, setLastSubmittedProposal] = useState<ProposalRecord | null>(null);
  const [emailDraft, setEmailDraft] = useState<FeedbackEmailDraft | null>(null);
  const [copiedDraft, setCopiedDraft] = useState(false);

  // Department Head email settings state (Admin & Supervisor only)
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [headNameInput, setHeadNameInput] = useState(emailSettings.departmentHeadName);
  const [headEmailInput, setHeadEmailInput] = useState(emailSettings.departmentHeadEmail);
  const [ccEmailsInput, setCcEmailsInput] = useState(emailSettings.ccEmails);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsError, setSettingsError] = useState('');
  const [settingsSuccess, setSettingsSuccess] = useState('');

  useEffect(() => {
    setHeadNameInput(emailSettings.departmentHeadName);
    setHeadEmailInput(emailSettings.departmentHeadEmail);
    setCcEmailsInput(emailSettings.ccEmails);
  }, [emailSettings]);

  // Form state inside Create/Edit modal
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ProposalCategory>('area_change');
  const [priority, setPriority] = useState<ProposalPriority>('normal');
  const [status, setStatus] = useState<ProposalStatus>('submitted');
  const [areaId, setAreaId] = useState('');
  const [submittedAt, setSubmittedAt] = useState('');
  const [proposedAreaChange, setProposedAreaChange] = useState('');
  const [processImprovement, setProcessImprovement] = useState('');
  const [proposedSolution, setProposedSolution] = useState('');
  const [expectedBenefit, setExpectedBenefit] = useState('');
  const [reviewNote, setReviewNote] = useState('');
  const [recipientEmail, setRecipientEmail] = useState(emailSettings.departmentHeadEmail);
  const [images, setImages] = useState<string[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filteredRecords = useMemo(() => {
    return filterProposalRecords(records, {
      query: searchQuery,
      category: filterCategory,
      status: filterStatus,
      areaId: filterAreaId,
    });
  }, [records, searchQuery, filterCategory, filterStatus, filterAreaId]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    filterCategory !== 'all' ||
    filterStatus !== 'all' ||
    filterAreaId !== 'all';

  const resetFilters = () => {
    setSearchQuery('');
    setFilterCategory('all');
    setFilterStatus('all');
    setFilterAreaId('all');
  };

  useEffect(() => {
    if (!modalOpen && !lightbox && !emailDraft) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightbox) {
          setLightbox(null);
        } else if (emailDraft) {
          setEmailDraft(null);
        } else if (!saving) {
          setModalOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, lightbox, emailDraft, saving]);

  const openEmailDraftForRecord = (record: ProposalRecord) => {
    const origin =
      typeof window !== 'undefined' && window.location.origin ? window.location.origin : '';
    const draft = buildProposalEmailDraft(record, emailSettings, origin);
    setCopiedDraft(false);
    setEmailDraft(draft);
  };

  const openCreateModal = (presetCategory: ProposalCategory = 'area_change') => {
    if (!canCreate) return;
    const defaultArea = sortedAreas[0];
    setEditingRecord(null);
    setTitle('');
    setCategory(presetCategory);
    setPriority('normal');
    setStatus('submitted');
    setAreaId(defaultArea?.id ?? '');
    setSubmittedAt(getCurrentLocalDateTimeInput());
    setProposedAreaChange('');
    setProcessImprovement('');
    setProposedSolution('');
    setExpectedBenefit('');
    setReviewNote('');
    setRecipientEmail(emailSettings.departmentHeadEmail);
    setImages([]);
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (record: ProposalRecord) => {
    if (!canManageProposals) return;
    setEditingRecord(record);
    setTitle(record.title);
    setCategory(record.category);
    setPriority(record.priority);
    setStatus(record.status);
    setAreaId(record.areaId);
    setSubmittedAt(record.submittedAt || getCurrentLocalDateTimeInput());
    setProposedAreaChange(record.proposedAreaChange);
    setProcessImprovement(record.processImprovement);
    setProposedSolution(record.proposedSolution);
    setExpectedBenefit(record.expectedBenefit);
    setReviewNote(record.reviewNote);
    setRecipientEmail(record.recipientEmail || emailSettings.departmentHeadEmail);
    setImages([...record.images]);
    setFormError('');
    setModalOpen(true);
  };

  const handlePhotoFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const remainingSlots = MAX_FEEDBACK_IMAGES - images.length;
    if (remainingSlots <= 0) {
      setFormError(`Tối đa ${MAX_FEEDBACK_IMAGES} hình ảnh minh họa cho mỗi kiến nghị.`);
      return;
    }

    setUploadingPhoto(true);
    setFormError('');
    try {
      const files = Array.from(fileList).slice(0, remainingSlots);
      const compressed: string[] = [];
      for (const file of files) {
        if (!file.type.startsWith('image/')) {
          throw new Error('Vui lòng chỉ chọn tệp hình ảnh (JPG, PNG, WebP...).');
        }
        const dataUrl = await compressFeedbackImageFile(file);
        compressed.push(dataUrl);
      }
      setImages((prev) => [...prev, ...compressed].slice(0, MAX_FEEDBACK_IMAGES));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không thể xử lý hình ảnh đã chọn.');
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleRemoveImage = (index: number) => {
    setImages((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const selectedArea = sortedAreas.find((a) => a.id === areaId);
    const resolvedAreaCode = selectedArea?.code ?? editingRecord?.areaCode ?? '';
    const resolvedAreaName = selectedArea?.name ?? editingRecord?.areaName ?? '';

    const effectiveStatus: ProposalStatus = canManageProposals ? status : 'submitted';
    const effectiveReviewNote = canManageProposals ? reviewNote : '';

    const validation = validateProposalInput({
      title,
      category,
      priority,
      status: effectiveStatus,
      areaId,
      areaCode: resolvedAreaCode,
      areaName: resolvedAreaName,
      proposedAreaChange,
      processImprovement,
      proposedSolution,
      expectedBenefit,
      reviewNote: effectiveReviewNote,
      recipientEmail,
      images,
      submittedAt,
    });

    if (!validation.ok) {
      setFormError(validation.error);
      return;
    }

    setSaving(true);
    setFormError('');
    setActionError('');
    try {
      if (editingRecord) {
        await onUpdate(editingRecord.id, validation.value);
        setModalOpen(false);
      } else {
        const createdRecord = await onCreate(validation.value);
        setModalOpen(false);
        setLastSubmittedProposal(createdRecord);
        openEmailDraftForRecord(createdRecord);
      }
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Không thể lưu kiến nghị lên máy chủ. Vui lòng thử lại.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (record: ProposalRecord, nextStatus: ProposalStatus) => {
    if (!canManageProposals) return;
    setBusyRecordId(record.id);
    setActionError('');
    try {
      await onUpdate(record.id, {
        title: record.title,
        category: record.category,
        priority: record.priority,
        status: nextStatus,
        areaId: record.areaId,
        areaCode: record.areaCode,
        areaName: record.areaName,
        proposedAreaChange: record.proposedAreaChange,
        processImprovement: record.processImprovement,
        proposedSolution: record.proposedSolution,
        expectedBenefit: record.expectedBenefit,
        reviewNote: record.reviewNote,
        recipientEmail: record.recipientEmail || emailSettings.departmentHeadEmail,
        images: record.images,
        submittedAt: record.submittedAt,
      });
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Không thể cập nhật trạng thái kiến nghị.',
      );
    } finally {
      setBusyRecordId(null);
    }
  };

  const handleConfirmDelete = async (proposalId: string) => {
    if (!canManageProposals) return;
    setBusyRecordId(proposalId);
    setActionError('');
    try {
      await onDelete(proposalId);
      setConfirmDeleteId(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Không thể xóa kiến nghị.');
    } finally {
      setBusyRecordId(null);
    }
  };

  const handleSaveSettingsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsError('');
    setSettingsSuccess('');
    const validation = validateFeedbackEmailSettings({
      departmentHeadName: headNameInput,
      departmentHeadEmail: headEmailInput,
      ccEmails: ccEmailsInput,
    });
    if (!validation.ok) {
      setSettingsError(validation.error);
      return;
    }
    setSettingsSaving(true);
    try {
      await onSaveEmailSettings(validation.value);
      setSettingsSuccess(
        `Đã lưu email Trưởng phòng mặc định: ${validation.value.departmentHeadEmail}`,
      );
    } catch (err) {
      setSettingsError(
        err instanceof Error ? err.message : 'Không thể lưu cấu hình email Trưởng phòng.',
      );
    } finally {
      setSettingsSaving(false);
    }
  };

  const handleCopyEmailDraft = async () => {
    if (!emailDraft) return;
    const textBlock = [
      `Đến: ${emailDraft.to}`,
      emailDraft.cc ? `CC: ${emailDraft.cc}` : '',
      `Tiêu đề: ${emailDraft.subject}`,
      '',
      emailDraft.body,
    ]
      .filter((line, idx) => idx !== 1 || Boolean(line))
      .join('\n');

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(textBlock);
      } else {
        const area = document.createElement('textarea');
        area.value = textBlock;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        document.execCommand('copy');
        document.body.removeChild(area);
      }
      setCopiedDraft(true);
      window.setTimeout(() => setCopiedDraft(false), 3000);
    } catch {
      setCopiedDraft(false);
    }
  };

  const isDraftEmailValid = Boolean(
    emailDraft && EMAIL_SIMPLE_PATTERN.test(emailDraft.to.trim()),
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
            {canManageProposals
              ? 'KIẾN NGHỊ 5S · QUẢN TRỊ & GIÁM SÁT'
              : 'KIẾN NGHỊ 5S · ĐỀ XUẤT CẢI TIẾN'}
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Kiến nghị &amp; Đề xuất cải tiến 5S
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-3xl">
            Gửi đề xuất thay đổi khu vực phụ trách, cải tiến quy trình thực hiện hoặc giải pháp nâng cao chất lượng 5S; hệ thống tổng hợp toàn bộ nội dung để gửi trực tiếp đến email Trưởng phòng.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0 self-start sm:self-auto">
          {canManageProposals && (
            <button
              type="button"
              onClick={() => {
                setSettingsError('');
                setSettingsSuccess('');
                setSettingsOpen((prev) => !prev);
              }}
              aria-expanded={settingsOpen}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
            >
              <Settings2 className="w-4 h-4 text-slate-500" />
              Cấu hình email Trưởng phòng
            </button>
          )}
          {canCreate && (
            <button
              type="button"
              onClick={() => openCreateModal('area_change')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors"
            >
              <Plus className="w-4 h-4" />
              Tạo kiến nghị mới
            </button>
          )}
        </div>
      </div>

      {/* Admin/Supervisor Department Head Email Config */}
      {canManageProposals && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-4 sm:px-5 py-3 bg-slate-50/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-start gap-2.5 text-xs text-slate-700 min-w-0">
              <Mail className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
              <span className="leading-relaxed break-words">
                Email Trưởng phòng nhận kiến nghị:{' '}
                <strong className="text-slate-900">{emailSettings.departmentHeadName}</strong> ·{' '}
                <span className="font-mono font-semibold text-teal-800 break-all">
                  {emailSettings.departmentHeadEmail}
                </span>
                {emailSettings.ccEmails ? ` (CC: ${emailSettings.ccEmails})` : ''}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setSettingsError('');
                setSettingsSuccess('');
                setSettingsOpen((prev) => !prev);
              }}
              className="text-xs font-semibold text-teal-700 hover:text-teal-900 self-start sm:self-auto shrink-0"
            >
              {settingsOpen ? 'Thu gọn' : 'Thay đổi'}
            </button>
          </div>

          {settingsOpen && (
            <form
              onSubmit={(e) => void handleSaveSettingsSubmit(e)}
              className="p-4 sm:p-5 border-t border-slate-200 space-y-3"
            >
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="prop-settings-head-name"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Tên / Chức danh người nhận <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="prop-settings-head-name"
                    type="text"
                    required
                    maxLength={100}
                    value={headNameInput}
                    onChange={(e) => setHeadNameInput(e.target.value)}
                    placeholder="Trưởng phòng QA/Lab"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>

                <div>
                  <label
                    htmlFor="prop-settings-head-email"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Email Trưởng phòng (Google hoặc Công ty){' '}
                    <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="prop-settings-head-email"
                    type="email"
                    required
                    maxLength={120}
                    value={headEmailInput}
                    onChange={(e) => setHeadEmailInput(e.target.value)}
                    placeholder="vutha@case-smq.vn"
                    className="w-full px-3 py-2 font-mono text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>

                <div>
                  <label
                    htmlFor="prop-settings-cc-emails"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Email CC (tùy chọn)
                  </label>
                  <input
                    id="prop-settings-cc-emails"
                    type="text"
                    maxLength={300}
                    value={ccEmailsInput}
                    onChange={(e) => setCcEmailsInput(e.target.value)}
                    placeholder="giam.sat@case-smq.vn"
                    className="w-full px-3 py-2 font-mono text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              </div>

              {settingsError && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{settingsError}</span>
                </div>
              )}

              {settingsSuccess && (
                <div
                  role="status"
                  className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{settingsSuccess}</span>
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="submit"
                  disabled={settingsSaving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors"
                >
                  {settingsSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Lưu cấu hình email
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* Quick Action Cards for the 3 core Proposal Pillars */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {QUICK_CATEGORY_CARDS.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.category}
              type="button"
              onClick={() => openCreateModal(card.category)}
              className="text-left bg-white rounded-xl border border-slate-200 hover:border-teal-400 hover:bg-teal-50/20 p-4 transition-colors group"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700 border border-teal-200">
                  <Icon className="w-4 h-4" />
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 group-hover:translate-x-0.5 transition-transform">
                  Soạn kiến nghị
                  <Plus className="w-3.5 h-3.5" />
                </span>
              </div>
              <h2 className="mt-3 text-sm font-bold text-slate-900">{card.title}</h2>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">{card.subtitle}</p>
            </button>
          );
        })}
      </section>

      {/* Non-admin/supervisor privacy & guidance banner + session confirmation */}
      {!canManageProposals && (
        <div className="space-y-3">
          <div className="rounded-xl border border-teal-200 bg-teal-50/60 px-4 py-3 flex items-start gap-2.5 text-xs text-teal-950">
            <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
            <span>
              <strong>Kiến nghị cá nhân &amp; Gửi Trưởng phòng:</strong> Bạn đang xem các kiến nghị do chính mình gửi. Sau khi lưu, hệ thống tự động soạn sẵn toàn bộ nội dung để gửi đến email Trưởng phòng (
              <span className="font-mono font-semibold">{emailSettings.departmentHeadEmail}</span>
              ).
            </span>
          </div>

          {lastSubmittedProposal && (
            <section
              data-testid="proposal-session-confirmation"
              className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-3 min-w-0">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-emerald-950">
                    Đã lưu kiến nghị 5S mới thành công
                  </p>
                  <p className="text-xs text-emerald-900 mt-0.5 leading-relaxed break-words">
                    {lastSubmittedProposal.title} · Người nhận:{' '}
                    <span className="font-mono break-all">
                      {lastSubmittedProposal.recipientEmail || emailSettings.departmentHeadEmail}
                    </span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => openEmailDraftForRecord(lastSubmittedProposal)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors shrink-0 self-start sm:self-auto"
              >
                <Mail className="w-3.5 h-3.5" />
                Gửi mail Trưởng phòng
              </button>
            </section>
          )}
        </div>
      )}

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs font-medium text-slate-500">
            {canManageProposals ? 'Tổng kiến nghị' : 'Kiến nghị đã gửi'}
          </p>
          <p className="mt-1.5 text-2xl font-bold font-mono text-slate-900 tabular-nums">
            {stats.total}
          </p>
          <p className="mt-1 text-xs text-slate-500">Tất cả hạng mục đề xuất</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs font-medium text-slate-500">Mới gửi</p>
          <p className="mt-1.5 text-2xl font-bold font-mono text-sky-700 tabular-nums">
            {stats.submitted}
          </p>
          <p className="mt-1 text-xs text-slate-500">Chờ Trưởng phòng tiếp nhận</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs font-medium text-slate-500">Đang xem xét</p>
          <p className="mt-1.5 text-2xl font-bold font-mono text-amber-700 tabular-nums">
            {stats.reviewing}
          </p>
          <p className="mt-1 text-xs text-slate-500">Đang đánh giá tính khả thi</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs font-medium text-slate-500">Đã duyệt / Áp dụng</p>
          <p className="mt-1.5 text-2xl font-bold font-mono text-emerald-700 tabular-nums">
            {stats.approvedOrImplemented}
          </p>
          <p className="mt-1 text-xs text-slate-500">Đã phê duyệt triển khai</p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm tiêu đề, thay đổi khu vực, cải tiến quy trình, giải pháp, người gửi..."
              aria-label="Tìm kiếm kiến nghị 5S"
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
            />
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Đặt lại bộ lọc
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value as 'all' | ProposalCategory)}
            aria-label="Lọc theo loại kiến nghị"
            className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
          >
            <option value="all">Tất cả phân loại kiến nghị</option>
            <option value="area_change">Đề xuất thay đổi khu vực phụ trách</option>
            <option value="process_improvement">Cải tiến quy trình thực hiện</option>
            <option value="solution_proposal">Đề xuất giải pháp</option>
            <option value="other">Kiến nghị khác</option>
          </select>

          <select
            value={filterAreaId}
            onChange={(e) => setFilterAreaId(e.target.value)}
            aria-label="Lọc theo khu vực 5S"
            className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
          >
            <option value="all">Tất cả khu vực 5S</option>
            {sortedAreas.map((area) => (
              <option key={area.id} value={area.id}>
                {area.code} — {area.name}
              </option>
            ))}
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as 'all' | ProposalStatus)}
            aria-label="Lọc theo trạng thái"
            className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="submitted">Mới gửi</option>
            <option value="reviewing">Đang xem xét</option>
            <option value="approved">Đã phê duyệt</option>
            <option value="implemented">Đã áp dụng</option>
            <option value="rejected">Chưa phù hợp</option>
          </select>
        </div>
      </div>

      {actionError && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Proposal Records List */}
      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center">
          <Loader2 className="w-6 h-6 text-teal-700 animate-spin mx-auto" />
          <p className="mt-2 text-sm text-slate-600">Đang tải danh sách kiến nghị 5S...</p>
        </div>
      ) : filteredRecords.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center">
          <Lightbulb className="w-9 h-9 text-slate-300 mx-auto" />
          <h2 className="mt-3 text-base font-semibold text-slate-900">
            {records.length === 0 ? 'Chưa có kiến nghị 5S nào' : 'Không tìm thấy kiến nghị phù hợp'}
          </h2>
          <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
            {records.length === 0
              ? 'Nhấn "Tạo kiến nghị mới" để đề xuất thay đổi khu vực phụ trách, cải tiến quy trình hoặc giải pháp 5S và gửi email đến Trưởng phòng.'
              : 'Thử thay đổi từ khóa tìm kiếm hoặc đặt lại bộ lọc để xem toàn bộ danh sách.'}
          </p>
          {records.length === 0 ? (
            <button
              type="button"
              onClick={() => openCreateModal('area_change')}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors"
            >
              <Plus className="w-4 h-4" />
              Tạo kiến nghị đầu tiên
            </button>
          ) : (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Hiển thị tất cả
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredRecords.map((item) => {
            const catMeta = PROPOSAL_CATEGORY_META[item.category];
            const priorityMeta = PROPOSAL_PRIORITY_META[item.priority];
            const statusMeta = PROPOSAL_STATUS_META[item.status];
            const isTerminal = item.status === 'implemented' || item.status === 'rejected';
            const canEditRecord = canManageProposals && (isAdmin || !isTerminal);
            const canDeleteRecord =
              isAdmin || (canManageProposals && item.proposerId === currentUserUid);
            const isBusy = busyRecordId === item.id;

            return (
              <article
                key={item.id}
                data-testid="proposal-record-card"
                className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-4"
              >
                {/* Card Header */}
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-semibold border rounded border-teal-200 bg-teal-50 text-teal-800">
                        {catMeta.label}
                      </span>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 text-[11px] font-semibold border rounded ${priorityMeta.tagClass}`}
                      >
                        {priorityMeta.label}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold ${statusMeta.textClass}`}
                      >
                        <span className={`w-2 h-2 rounded-full ${statusMeta.dotClass}`} />
                        {statusMeta.label}
                      </span>
                    </div>
                    <h2 className="text-base sm:text-lg font-semibold text-slate-900 leading-snug">
                      {item.title}
                    </h2>
                  </div>

                  {/* Card Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEmailDraftForRecord(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 transition-colors"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      Gửi mail Trưởng phòng
                    </button>

                    {canEditRecord && item.status === 'submitted' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleQuickStatus(item, 'reviewing')}
                        className="px-2.5 py-1.5 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 disabled:opacity-50 transition-colors"
                      >
                        Xem xét
                      </button>
                    )}

                    {canEditRecord && (item.status === 'submitted' || item.status === 'reviewing') && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleQuickStatus(item, 'approved')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 disabled:opacity-50 transition-colors"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Phê duyệt
                      </button>
                    )}

                    {canEditRecord && item.status === 'approved' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleQuickStatus(item, 'implemented')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 disabled:opacity-50 transition-colors"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Đã áp dụng
                      </button>
                    )}

                    {canEditRecord && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => openEditModal(item)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Sửa / Duyệt
                      </button>
                    )}

                    {canDeleteRecord &&
                      (confirmDeleteId === item.id ? (
                        <div className="inline-flex items-center gap-1.5 bg-rose-50 border border-rose-200 rounded-lg px-2 py-1">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleConfirmDelete(item.id)}
                            className="px-2 py-0.5 text-xs font-semibold text-white bg-rose-600 rounded hover:bg-rose-700 disabled:opacity-50"
                          >
                            Xác nhận xóa
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-1.5 py-0.5 text-xs font-medium text-slate-600 hover:text-slate-900"
                          >
                            Hủy
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteId(item.id)}
                          aria-label={`Xóa kiến nghị ${item.title}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-rose-700 bg-white border border-rose-200 rounded-lg hover:bg-rose-50 disabled:opacity-50 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Xóa
                        </button>
                      ))}
                  </div>
                </div>

                {/* Metadata Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 bg-slate-50 border border-slate-200/80 rounded-lg p-3 text-xs">
                  <div className="flex items-start gap-2 min-w-0">
                    <MapPin className="w-3.5 h-3.5 text-teal-700 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <span className="block text-[11px] text-slate-500">Khu vực 5S liên quan</span>
                      <span className="font-semibold text-slate-900 break-words">
                        <span className="font-mono">{item.areaCode}</span> — {item.areaName}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-start gap-2 min-w-0">
                    <User className="w-3.5 h-3.5 text-teal-700 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <span className="block text-[11px] text-slate-500">Người đề xuất</span>
                      <span className="font-semibold text-slate-900 break-words">
                        {item.proposerName}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-start gap-2 min-w-0">
                    <Clock className="w-3.5 h-3.5 text-teal-700 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <span className="block text-[11px] text-slate-500">Thời gian gửi</span>
                      <span className="font-semibold text-slate-900 font-mono tabular-nums">
                        {formatFeedbackDateTime(item.submittedAt)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-start gap-2 min-w-0">
                    <Mail className="w-3.5 h-3.5 text-teal-700 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <span className="block text-[11px] text-slate-500">Email Trưởng phòng</span>
                      <span className="font-semibold font-mono text-teal-800 break-all">
                        {item.recipientEmail || emailSettings.departmentHeadEmail}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Proposal Content Sections */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                  {item.proposedAreaChange && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3 space-y-1">
                      <p className="text-xs font-bold text-slate-800">
                        1. Đề xuất thay đổi khu vực phụ trách
                      </p>
                      <p className="text-xs text-slate-700 whitespace-pre-line leading-relaxed">
                        {item.proposedAreaChange}
                      </p>
                    </div>
                  )}

                  {item.processImprovement && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3 space-y-1">
                      <p className="text-xs font-bold text-slate-800">
                        2. Cải tiến quy trình thực hiện
                      </p>
                      <p className="text-xs text-slate-700 whitespace-pre-line leading-relaxed">
                        {item.processImprovement}
                      </p>
                    </div>
                  )}

                  {item.proposedSolution && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3 space-y-1">
                      <p className="text-xs font-bold text-slate-800">
                        3. Đề xuất giải pháp cụ thể
                      </p>
                      <p className="text-xs text-slate-700 whitespace-pre-line leading-relaxed">
                        {item.proposedSolution}
                      </p>
                    </div>
                  )}

                  {item.expectedBenefit && (
                    <div className="rounded-lg border border-teal-100 bg-teal-50/40 p-3 space-y-1">
                      <p className="text-xs font-bold text-teal-900">
                        4. Hiệu quả kỳ vọng / Lý do đề xuất
                      </p>
                      <p className="text-xs text-teal-950/90 whitespace-pre-line leading-relaxed">
                        {item.expectedBenefit}
                      </p>
                    </div>
                  )}
                </div>

                {item.reviewNote && (
                  <div className="rounded-lg border border-indigo-200 bg-indigo-50/60 px-3.5 py-2.5 text-xs text-indigo-950">
                    <span className="font-bold">Ý kiến phản hồi của Quản trị / Trưởng phòng: </span>
                    <span className="whitespace-pre-line">{item.reviewNote}</span>
                  </div>
                )}

                {/* Images */}
                {item.images.length > 0 && (
                  <div className="flex flex-wrap gap-2.5 pt-1">
                    {item.images.map((src, idx) => (
                      <button
                        key={`${item.id}-img-${idx}`}
                        type="button"
                        onClick={() =>
                          setLightbox({
                            images: item.images,
                            index: idx,
                            caption: `${item.areaCode} · ${item.title}`,
                          })
                        }
                        className="group relative h-20 w-28 rounded-lg overflow-hidden border border-slate-200 bg-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                      >
                        <img
                          src={src}
                          alt={`Ảnh minh họa ${idx + 1} - ${item.title}`}
                          className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-150"
                        />
                        <span className="absolute inset-0 bg-slate-900/0 group-hover:bg-slate-900/25 flex items-center justify-center transition-colors">
                          <ZoomIn className="w-4 h-4 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Proposal Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
          onClick={() => !saving && setModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="proposal-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[92dvh] flex flex-col bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 shrink-0">
              <div>
                <h2 id="proposal-modal-title" className="text-base font-bold text-slate-900">
                  {editingRecord ? 'Cập nhật & Phê duyệt kiến nghị 5S' : 'Tạo kiến nghị 5S mới'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Điền đề xuất thay đổi khu vực phụ trách, cải tiến quy trình hoặc giải pháp; sau khi lưu sẽ tự động mở bản nháp gửi email Trưởng phòng.
                </p>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => setModalOpen(false)}
                aria-label="Đóng hộp thoại kiến nghị"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSubmitForm(e)}
              className="flex flex-col flex-1 min-h-0"
            >
              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
                <div>
                  <label
                    htmlFor="prop-title"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Tiêu đề kiến nghị <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="prop-title"
                    type="text"
                    required
                    maxLength={MAX_PROPOSAL_TITLE_LENGTH}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="VD: Đề xuất điều chỉnh phạm vi KV-02 và rút gọn bước kiểm tra đầu ca"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="prop-category"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Loại kiến nghị trọng tâm <span className="text-rose-600">*</span>
                    </label>
                    <select
                      id="prop-category"
                      value={category}
                      onChange={(e) => setCategory(e.target.value as ProposalCategory)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                    >
                      <option value="area_change">Đề xuất thay đổi khu vực phụ trách</option>
                      <option value="process_improvement">Cải tiến quy trình thực hiện</option>
                      <option value="solution_proposal">Đề xuất giải pháp</option>
                      <option value="other">Kiến nghị khác</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="prop-area"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Khu vực 5S liên quan <span className="text-rose-600">*</span>
                    </label>
                    <select
                      id="prop-area"
                      required
                      value={areaId}
                      onChange={(e) => setAreaId(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                    >
                      <option value="" disabled>
                        — Chọn khu vực 5S —
                      </option>
                      {sortedAreas.map((area) => (
                        <option key={area.id} value={area.id}>
                          {area.code} — {area.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label
                      htmlFor="prop-priority"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Mức độ ưu tiên
                    </label>
                    <select
                      id="prop-priority"
                      value={priority}
                      onChange={(e) => setPriority(e.target.value as ProposalPriority)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                    >
                      <option value="normal">Đề xuất định kỳ</option>
                      <option value="high">Ưu tiên cao</option>
                      <option value="urgent">Cần xem xét sớm</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="prop-submitted-at"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Thời gian gửi <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="prop-submitted-at"
                      type="datetime-local"
                      required
                      value={submittedAt}
                      onChange={(e) => setSubmittedAt(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="prop-recipient-email"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Email Trưởng phòng nhận <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="prop-recipient-email"
                      type="email"
                      required
                      value={recipientEmail}
                      onChange={(e) => setRecipientEmail(e.target.value)}
                      placeholder="vutha@case-smq.vn"
                      className="w-full px-3 py-2 font-mono text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>
                </div>

                {/* Structured proposal content fields */}
                <div className="space-y-3 pt-1">
                  <div>
                    <label
                      htmlFor="prop-area-change"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      1. Đề xuất thay đổi khu vực phụ trách{' '}
                      {category === 'area_change' && <span className="text-rose-600">*</span>}
                    </label>
                    <textarea
                      id="prop-area-change"
                      rows={2}
                      required={category === 'area_change'}
                      maxLength={MAX_PROPOSAL_AREA_TEXT_LENGTH}
                      value={proposedAreaChange}
                      onChange={(e) => setProposedAreaChange(e.target.value)}
                      placeholder="VD: Đề xuất bàn giao khu vực tủ dung môi KV-03 sang nhóm Lab Hóa phụ trách chính từ tháng 01/2027..."
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 resize-y"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="prop-process-improvement"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      2. Cải tiến quy trình thực hiện{' '}
                      {category === 'process_improvement' && (
                        <span className="text-rose-600">*</span>
                      )}
                    </label>
                    <textarea
                      id="prop-process-improvement"
                      rows={3}
                      required={category === 'process_improvement'}
                      maxLength={MAX_PROPOSAL_TEXT_LENGTH}
                      value={processImprovement}
                      onChange={(e) => setProcessImprovement(e.target.value)}
                      placeholder="VD: Gộp bước kiểm tra khay hóa chất đầu ca và cuối ca thành checklist 5 phút trước bàn giao ca..."
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 resize-y"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="prop-solution"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      3. Đề xuất giải pháp{' '}
                      {category === 'solution_proposal' && (
                        <span className="text-rose-600">*</span>
                      )}
                    </label>
                    <textarea
                      id="prop-solution"
                      rows={3}
                      required={category === 'solution_proposal'}
                      maxLength={MAX_PROPOSAL_TEXT_LENGTH}
                      value={proposedSolution}
                      onChange={(e) => setProposedSolution(e.target.value)}
                      placeholder="VD: Trang bị bảng mã QR định vị vị trí khay dụng cụ chống nước và vạch sơn phân khu màu vàng chuẩn..."
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 resize-y"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="prop-benefit"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      4. Hiệu quả kỳ vọng / Lý do đề xuất (tùy chọn)
                    </label>
                    <textarea
                      id="prop-benefit"
                      rows={2}
                      maxLength={MAX_PROPOSAL_BENEFIT_LENGTH}
                      value={expectedBenefit}
                      onChange={(e) => setExpectedBenefit(e.target.value)}
                      placeholder="VD: Giảm 30% thời gian chuẩn bị đầu ca và tránh thất lạc dụng cụ liên khu vực."
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 resize-y"
                    />
                  </div>
                </div>

                {/* Illustration Photos */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-semibold text-slate-700">
                      Hình ảnh minh họa / Sơ đồ đính kèm (tối đa {MAX_FEEDBACK_IMAGES} ảnh)
                    </span>
                    <span className="text-[11px] font-mono text-slate-500">
                      {images.length}/{MAX_FEEDBACK_IMAGES}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    {images.map((src, idx) => (
                      <div
                        key={`upload-prop-${idx}`}
                        className="relative h-20 w-24 rounded-lg overflow-hidden border border-slate-200 bg-slate-100"
                      >
                        <img
                          src={src}
                          alt={`Ảnh kiến nghị ${idx + 1}`}
                          className="h-full w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveImage(idx)}
                          aria-label={`Xóa ảnh ${idx + 1}`}
                          className="absolute top-1 right-1 p-1 rounded-full bg-slate-900/75 text-white hover:bg-rose-600 transition-colors"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}

                    {images.length < MAX_FEEDBACK_IMAGES && (
                      <label className="h-20 px-4 rounded-lg border-2 border-dashed border-slate-300 hover:border-teal-500 hover:bg-teal-50/40 flex flex-col items-center justify-center gap-1 text-xs font-semibold text-slate-600 cursor-pointer transition-colors">
                        {uploadingPhoto ? (
                          <Loader2 className="w-4 h-4 animate-spin text-teal-700" />
                        ) : (
                          <Camera className="w-4 h-4 text-teal-700" />
                        )}
                        <span>{uploadingPhoto ? 'Đang nén ảnh...' : 'Thêm ảnh minh họa'}</span>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/*"
                          multiple
                          className="hidden"
                          onChange={(e) => void handlePhotoFilesSelected(e.target.files)}
                        />
                      </label>
                    )}
                  </div>
                </div>

                {/* Status & Review Note (Admin & Supervisor only) */}
                {canManageProposals && (
                  <div className="pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    <div>
                      <label
                        htmlFor="prop-status"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Trạng thái xem xét
                      </label>
                      <select
                        id="prop-status"
                        value={status}
                        onChange={(e) => setStatus(e.target.value as ProposalStatus)}
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                      >
                        <option value="submitted">Mới gửi</option>
                        <option value="reviewing">Đang xem xét</option>
                        <option value="approved">Đã phê duyệt</option>
                        <option value="implemented">Đã áp dụng</option>
                        <option value="rejected">Chưa phù hợp</option>
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label
                        htmlFor="prop-review-note"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Ý kiến phản hồi / Quyết định của Trưởng phòng
                      </label>
                      <input
                        id="prop-review-note"
                        type="text"
                        maxLength={MAX_PROPOSAL_REVIEW_NOTE_LENGTH}
                        value={reviewNote}
                        onChange={(e) => setReviewNote(e.target.value)}
                        placeholder="Ghi chú phê duyệt, thời điểm áp dụng hoặc hướng điều chỉnh..."
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                      />
                    </div>
                  </div>
                )}

                {formError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{formError}</span>
                  </div>
                )}
              </div>

              <div className="shrink-0 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 px-5 py-3.5 border-t border-slate-200 bg-slate-50/70">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setModalOpen(false)}
                  className="w-full sm:w-auto px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 text-center"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving || uploadingPhoto}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  {editingRecord
                    ? 'Cập nhật kiến nghị'
                    : 'Lưu & Gửi toàn bộ đến email Trưởng phòng'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Email Department Head Notification Modal */}
      {emailDraft && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
          onClick={() => setEmailDraft(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="proposal-email-draft-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[90dvh] flex flex-col bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700 border border-teal-200">
                  <Mail className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 id="proposal-email-draft-title" className="text-base font-bold text-slate-900">
                    Gửi toàn bộ nội dung kiến nghị đến Trưởng phòng
                  </h2>
                  <p className="text-xs text-slate-500">
                    Hỗ trợ gửi qua phần mềm mail công ty (Outlook/Mail) hoặc Gmail Web
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEmailDraft(null)}
                aria-label="Đóng hộp thoại gửi email kiến nghị"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="prop-mail-draft-to"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Đến (Email Trưởng phòng) <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="prop-mail-draft-to"
                    type="email"
                    value={emailDraft.to}
                    onChange={(e) =>
                      setEmailDraft((prev) => (prev ? { ...prev, to: e.target.value } : prev))
                    }
                    placeholder="vutha@case-smq.vn"
                    className="w-full px-3 py-2 font-mono text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>

                <div>
                  <label
                    htmlFor="prop-mail-draft-cc"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    CC (tùy chọn)
                  </label>
                  <input
                    id="prop-mail-draft-cc"
                    type="text"
                    value={emailDraft.cc}
                    onChange={(e) =>
                      setEmailDraft((prev) => (prev ? { ...prev, cc: e.target.value } : prev))
                    }
                    placeholder="giam.sat@case-smq.vn"
                    className="w-full px-3 py-2 font-mono text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="prop-mail-draft-subject"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Tiêu đề email
                </label>
                <input
                  id="prop-mail-draft-subject"
                  type="text"
                  value={emailDraft.subject}
                  onChange={(e) =>
                    setEmailDraft((prev) => (prev ? { ...prev, subject: e.target.value } : prev))
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div>
                <label
                  htmlFor="prop-mail-draft-body"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Toàn bộ nội dung kiến nghị
                </label>
                <textarea
                  id="prop-mail-draft-body"
                  rows={10}
                  value={emailDraft.body}
                  onChange={(e) =>
                    setEmailDraft((prev) => (prev ? { ...prev, body: e.target.value } : prev))
                  }
                  className="w-full px-3 py-2 text-xs font-mono leading-relaxed border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 resize-y"
                />
              </div>

              {!isDraftEmailValid && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>Vui lòng nhập địa chỉ email Trưởng phòng hợp lệ trước khi gửi.</span>
                </div>
              )}
            </div>

            <div className="shrink-0 flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5 px-5 py-3.5 border-t border-slate-200 bg-slate-50/70">
              <button
                type="button"
                onClick={() => void handleCopyEmailDraft()}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
              >
                {copiedDraft ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    Đã sao chép toàn bộ nội dung
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Sao chép toàn bộ nội dung
                  </>
                )}
              </button>

              <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
                {isDraftEmailValid && (
                  <>
                    <a
                      href={buildGmailComposeUrl(emailDraft)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Gửi qua Gmail Web
                    </a>
                    <a
                      href={buildMailtoUrl(emailDraft)}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Mở ứng dụng Email (Công ty / Mail)
                    </a>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setEmailDraft(null)}
                  className="w-full sm:w-auto px-3 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 text-center"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Full-size Photo Lightbox */}
      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Xem ảnh kiến nghị cỡ lớn"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/85 p-4"
          onClick={() => setLightbox(null)}
        >
          <div
            className="relative max-w-4xl w-full flex flex-col items-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-full flex items-center justify-between text-white text-sm">
              <span className="truncate font-medium">
                {lightbox.caption} ({lightbox.index + 1}/{lightbox.images.length})
              </span>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                aria-label="Đóng xem ảnh"
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <img
              src={lightbox.images[lightbox.index]}
              alt={lightbox.caption}
              className="max-h-[75dvh] w-auto max-w-full rounded-lg border border-white/15 object-contain bg-slate-900"
            />
            {lightbox.images.length > 1 && (
              <div className="flex items-center gap-2">
                {lightbox.images.map((_, idx) => (
                  <button
                    key={`prop-lb-btn-${idx}`}
                    type="button"
                    onClick={() => setLightbox({ ...lightbox, index: idx })}
                    className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors ${
                      idx === lightbox.index
                        ? 'bg-teal-600 text-white'
                        : 'bg-white/15 text-white/80 hover:bg-white/25'
                    }`}
                  >
                    Ảnh {idx + 1}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
