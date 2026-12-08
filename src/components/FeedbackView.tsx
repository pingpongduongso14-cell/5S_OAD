import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  FlaskConical,
  Layers,
  Loader2,
  Lock,
  Mail,
  MapPin,
  MessageSquareWarning,
  Plus,
  RotateCcw,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  Trash2,
  User,
  X,
  ZoomIn,
} from 'lucide-react';
import type { Area } from '../types/fiveS';
import {
  FEEDBACK_SEVERITY_META,
  FEEDBACK_STATUS_META,
  FLOOR_SUGGESTIONS,
  MAX_DESCRIPTION_LENGTH,
  MAX_FEEDBACK_IMAGES,
  MAX_RESOLUTION_NOTE_LENGTH,
  buildDepartmentHeadEmailDraft,
  buildGmailComposeUrl,
  buildMailtoUrl,
  computeFeedbackStats,
  filterFeedbackRecords,
  formatFeedbackDateTime,
  getCurrentLocalDateTimeInput,
  validateFeedbackEmailSettings,
  validateFeedbackInput,
  type FeedbackEmailDraft,
  type FeedbackEmailSettings,
  type FeedbackInput,
  type FeedbackRecord,
  type FeedbackSeverity,
  type FeedbackStatus,
} from '../utils/feedbackLogic';
import { sortAreasByCode } from '../utils/fiveSLogic';
import { compressFeedbackImageFile } from '../utils/storage';

interface FeedbackViewProps {
  areas: Area[];
  records: FeedbackRecord[];
  loading: boolean;
  isAdmin: boolean;
  canViewContent: boolean;
  canCreate: boolean;
  currentUserUid: string;
  currentUserName: string;
  emailSettings: FeedbackEmailSettings;
  onCreate: (input: FeedbackInput) => Promise<FeedbackRecord>;
  onUpdate: (feedbackId: string, input: FeedbackInput) => Promise<void>;
  onDelete: (feedbackId: string) => Promise<void>;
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

export function FeedbackView({
  areas,
  records,
  loading,
  isAdmin,
  canViewContent,
  canCreate,
  currentUserUid,
  currentUserName,
  emailSettings,
  onCreate,
  onUpdate,
  onDelete,
  onSaveEmailSettings,
}: FeedbackViewProps) {
  const sortedAreas = useMemo(() => sortAreasByCode(areas), [areas]);
  const stats = useMemo(
    () => (canViewContent ? computeFeedbackStats(records) : computeFeedbackStats([])),
    [canViewContent, records],
  );

  // Filter state (Admin & Supervisor only)
  const [searchQuery, setSearchQuery] = useState('');
  const [filterAreaId, setFilterAreaId] = useState('all');
  const [filterLab, setFilterLab] = useState('all');
  const [filterFloor, setFilterFloor] = useState('all');
  const [filterStatus, setFilterStatus] = useState<'all' | FeedbackStatus>('all');
  const [filterSeverity, setFilterSeverity] = useState<'all' | FeedbackSeverity>('all');

  // Action feedback & modals
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<FeedbackRecord | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyRecordId, setBusyRecordId] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);

  // Session confirmation & Email draft modal state
  const [lastSubmittedFeedback, setLastSubmittedFeedback] = useState<FeedbackRecord | null>(null);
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
  const [areaId, setAreaId] = useState('');
  const [lab, setLab] = useState('');
  const [floor, setFloor] = useState('');
  const [locationDetail, setLocationDetail] = useState('');
  const [reportedAt, setReportedAt] = useState('');
  const [severity, setSeverity] = useState<FeedbackSeverity>('medium');
  const [status, setStatus] = useState<FeedbackStatus>('open');
  const [description, setDescription] = useState('');
  const [resolutionNote, setResolutionNote] = useState('');
  const [notifyEmail, setNotifyEmail] = useState(emailSettings.departmentHeadEmail);
  const [images, setImages] = useState<string[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const labOptions = useMemo(() => {
    const set = new Set<string>();
    for (const a of sortedAreas) {
      if (a.department.trim()) set.add(a.department.trim());
    }
    if (canViewContent) {
      for (const r of records) {
        if (r.lab.trim()) set.add(r.lab.trim());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [sortedAreas, records, canViewContent]);

  const floorOptions = useMemo(() => {
    if (!canViewContent) return [];
    const set = new Set<string>();
    for (const r of records) {
      if (r.floor.trim()) set.add(r.floor.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [records, canViewContent]);

  const filteredRecords = useMemo(() => {
    if (!canViewContent) return [];
    return filterFeedbackRecords(records, {
      query: searchQuery,
      areaId: filterAreaId,
      lab: filterLab,
      floor: filterFloor,
      status: filterStatus,
      severity: filterSeverity,
    });
  }, [
    canViewContent,
    records,
    searchQuery,
    filterAreaId,
    filterLab,
    filterFloor,
    filterStatus,
    filterSeverity,
  ]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    filterAreaId !== 'all' ||
    filterLab !== 'all' ||
    filterFloor !== 'all' ||
    filterStatus !== 'all' ||
    filterSeverity !== 'all';

  const resetFilters = () => {
    setSearchQuery('');
    setFilterAreaId('all');
    setFilterLab('all');
    setFilterFloor('all');
    setFilterStatus('all');
    setFilterSeverity('all');
  };

  // Escape key closes modal, email draft, or lightbox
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

  const openEmailDraftForRecord = (record: FeedbackRecord) => {
    const origin =
      typeof window !== 'undefined' && window.location.origin ? window.location.origin : '';
    const draft = buildDepartmentHeadEmailDraft(record, emailSettings, origin);
    setCopiedDraft(false);
    setEmailDraft(draft);
  };

  const openCreateModal = () => {
    if (!canCreate) return;
    const defaultArea = sortedAreas[0];
    setEditingRecord(null);
    setTitle('');
    setAreaId(defaultArea?.id ?? '');
    setLab(defaultArea?.department ?? '');
    setFloor('Tầng 1');
    setLocationDetail('');
    setReportedAt(getCurrentLocalDateTimeInput());
    setSeverity('medium');
    setStatus('open');
    setDescription('');
    setResolutionNote('');
    setNotifyEmail(emailSettings.departmentHeadEmail);
    setImages([]);
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (record: FeedbackRecord) => {
    if (!canViewContent) return;
    setEditingRecord(record);
    setTitle(record.title);
    setAreaId(record.areaId);
    setLab(record.lab);
    setFloor(record.floor);
    setLocationDetail(record.locationDetail);
    setReportedAt(record.reportedAt || getCurrentLocalDateTimeInput());
    setSeverity(record.severity);
    setStatus(record.status);
    setDescription(record.description);
    setResolutionNote(record.resolutionNote);
    setNotifyEmail(record.notifyEmail || emailSettings.departmentHeadEmail);
    setImages([...record.images]);
    setFormError('');
    setModalOpen(true);
  };

  const handleSelectAreaChange = (nextAreaId: string) => {
    const prevArea = sortedAreas.find((a) => a.id === areaId);
    const nextArea = sortedAreas.find((a) => a.id === nextAreaId);
    setAreaId(nextAreaId);
    if (
      nextArea &&
      nextArea.department.trim() &&
      (!lab.trim() || lab.trim() === (prevArea?.department ?? '').trim())
    ) {
      setLab(nextArea.department.trim());
    }
  };

  const handlePhotoFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const remainingSlots = MAX_FEEDBACK_IMAGES - images.length;
    if (remainingSlots <= 0) {
      setFormError(`Tối đa ${MAX_FEEDBACK_IMAGES} hình ảnh cho mỗi phản ánh.`);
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

    const effectiveStatus: FeedbackStatus = canViewContent ? status : 'open';
    const effectiveResolutionNote = canViewContent ? resolutionNote : '';

    const validation = validateFeedbackInput({
      title,
      lab,
      areaId,
      areaCode: resolvedAreaCode,
      areaName: resolvedAreaName,
      floor,
      locationDetail,
      reportedAt,
      description,
      severity,
      status: effectiveStatus,
      resolutionNote: effectiveResolutionNote,
      images,
      notifyEmail,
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
        setLastSubmittedFeedback(createdRecord);
        openEmailDraftForRecord(createdRecord);
      }
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Không thể lưu phản ánh lên máy chủ. Vui lòng thử lại.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (record: FeedbackRecord, nextStatus: FeedbackStatus) => {
    if (!canViewContent) return;
    setBusyRecordId(record.id);
    setActionError('');
    try {
      await onUpdate(record.id, {
        title: record.title,
        lab: record.lab,
        areaId: record.areaId,
        areaCode: record.areaCode,
        areaName: record.areaName,
        floor: record.floor,
        locationDetail: record.locationDetail,
        reportedAt: record.reportedAt,
        description: record.description,
        severity: record.severity,
        status: nextStatus,
        resolutionNote: record.resolutionNote,
        images: record.images,
        notifyEmail: record.notifyEmail,
      });
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Không thể cập nhật trạng thái phản ánh.',
      );
    } finally {
      setBusyRecordId(null);
    }
  };

  const handleConfirmDelete = async (feedbackId: string) => {
    if (!canViewContent) return;
    setBusyRecordId(feedbackId);
    setActionError('');
    try {
      await onDelete(feedbackId);
      setConfirmDeleteId(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Không thể xóa phản ánh.');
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
            {canViewContent
              ? 'PHẢN ÁNH 5S · QUẢN TRỊ & GIÁM SÁT'
              : 'PHẢN ÁNH 5S · GỬI PHẢN ÁNH MỚI'}
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Phản ánh hiện trường 5S
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            {canViewContent
              ? 'Mọi tài khoản đều có quyền tạo phản ánh mới và gửi nội dung đến email Trưởng phòng (Google hoặc email công ty). Danh sách và kết quả phản ánh chỉ hiển thị cho Quản trị viên và Giám sát.'
              : 'Ghi nhận tồn tại hiện trường kèm hình ảnh, Lab, khu vực 5S, vị trí tầng và gửi nội dung trực tiếp đến email Trưởng phòng (Google hoặc email công ty).'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0 self-start sm:self-auto">
          {canViewContent && (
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
              onClick={openCreateModal}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors"
            >
              <Plus className="w-4 h-4" />
              Tạo phản ánh mới
            </button>
          )}
        </div>
      </div>

      {/* Admin/Supervisor Department Head Email Configuration Panel */}
      {canViewContent && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-4 sm:px-5 py-3 bg-slate-50/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-start gap-2.5 text-xs text-slate-700 min-w-0">
              <Mail className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
              <span className="leading-relaxed break-words">
                Email Trưởng phòng mặc định nhận phản ánh:{' '}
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
                    htmlFor="settings-head-name"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Tên / Chức danh người nhận <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="settings-head-name"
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
                    htmlFor="settings-head-email"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Email Trưởng phòng (Google hoặc Công ty){' '}
                    <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="settings-head-email"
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
                    htmlFor="settings-cc-emails"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Email CC (tùy chọn)
                  </label>
                  <input
                    id="settings-cc-emails"
                    type="text"
                    maxLength={300}
                    value={ccEmailsInput}
                    onChange={(e) => setCcEmailsInput(e.target.value)}
                    placeholder="giam.sat@case-smq.vn, qa@gmail.com"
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

      {/* Restricted View Notice for Auditor & Viewer (CAN create & email, CANNOT view feedback results) */}
      {!canViewContent && (
        <div className="space-y-4">
          <section
            data-testid="feedback-restricted-notice"
            className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8 space-y-5"
          >
            <div className="flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-teal-200 bg-teal-50 text-teal-700">
                <Send className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  Tạo phản ánh mới &amp; gửi email đến Trưởng phòng
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Tài khoản của bạn có đầy đủ quyền khởi tạo phản ánh 5S mới và xuất nội dung để
                  gửi trực tiếp đến email Trưởng phòng (hỗ trợ cả email công ty như{' '}
                  <span className="font-mono font-semibold text-slate-800">
                    {emailSettings.departmentHeadEmail}
                  </span>{' '}
                  hoặc Gmail).
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-950">
              <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>
                <strong>Quyền xem kết quả được bảo mật:</strong> Danh sách phản ánh, thống kê tồn
                đọng và kết quả xử lý chỉ hiển thị cho tài khoản{' '}
                <strong>Quản trị viên</strong> và <strong>Giám sát</strong>.
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="text-xs text-slate-600">
                Người nhận mặc định:{' '}
                <strong className="text-slate-900">{emailSettings.departmentHeadName}</strong> ·{' '}
                <span className="font-mono font-semibold text-teal-800">
                  {emailSettings.departmentHeadEmail}
                </span>
              </div>
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors"
              >
                <Plus className="w-4 h-4" />
                Tạo phản ánh mới ngay
              </button>
            </div>
          </section>

          {lastSubmittedFeedback && (
            <section
              data-testid="feedback-session-confirmation"
              className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-3 min-w-0">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-emerald-950">
                    Đã gửi phản ánh mới thành công
                  </p>
                  <p className="text-xs text-emerald-900 mt-0.5 leading-relaxed break-words">
                    {lastSubmittedFeedback.title} · Người nhận:{' '}
                    <span className="font-mono break-all">
                      {lastSubmittedFeedback.notifyEmail || emailSettings.departmentHeadEmail}
                    </span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => openEmailDraftForRecord(lastSubmittedFeedback)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors shrink-0 self-start sm:self-auto"
              >
                <Mail className="w-3.5 h-3.5" />
                Gửi mail Trưởng phòng
              </button>
            </section>
          )}
        </div>
      )}

      {/* Full KPI Summary Cards, Filter Bar & Feedback List — Strictly Admin & Supervisor only */}
      {canViewContent && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs font-medium text-slate-500">Tổng phản ánh</p>
              <p className="mt-1.5 text-2xl font-bold font-mono text-slate-900 tabular-nums">
                {stats.total}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {stats.highSeverityOpen > 0
                  ? `${stats.highSeverityOpen} mục khẩn cấp chưa xong`
                  : 'Không có mục khẩn cấp tồn đọng'}
              </p>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs font-medium text-slate-500">Mới ghi nhận</p>
              <p className="mt-1.5 text-2xl font-bold font-mono text-rose-700 tabular-nums">
                {stats.open}
              </p>
              <p className="mt-1 text-xs text-slate-500">Cần phân công xử lý</p>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs font-medium text-slate-500">Đang xử lý</p>
              <p className="mt-1.5 text-2xl font-bold font-mono text-amber-700 tabular-nums">
                {stats.inProgress}
              </p>
              <p className="mt-1 text-xs text-slate-500">Đang theo dõi khắc phục</p>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs font-medium text-slate-500">Đã khắc phục</p>
              <p className="mt-1.5 text-2xl font-bold font-mono text-emerald-700 tabular-nums">
                {stats.resolved}
              </p>
              <p className="mt-1 text-xs text-slate-500">Hoàn tất kiểm tra hiện trường</p>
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
                  placeholder="Tìm tiêu đề, mô tả, Lab, khu vực 5S, tầng, người phản ánh..."
                  aria-label="Tìm kiếm phản ánh 5S"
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

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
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
                value={filterLab}
                onChange={(e) => setFilterLab(e.target.value)}
                aria-label="Lọc theo Lab"
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                <option value="all">Tất cả Lab</option>
                {labOptions.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>

              <select
                value={filterFloor}
                onChange={(e) => setFilterFloor(e.target.value)}
                aria-label="Lọc theo vị trí tầng"
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                <option value="all">Tất cả vị trí tầng</option>
                {floorOptions.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>

              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value as 'all' | FeedbackStatus)}
                aria-label="Lọc theo trạng thái"
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                <option value="all">Tất cả trạng thái</option>
                <option value="open">Mới ghi nhận</option>
                <option value="in_progress">Đang xử lý</option>
                <option value="resolved">Đã khắc phục</option>
              </select>

              <select
                value={filterSeverity}
                onChange={(e) => setFilterSeverity(e.target.value as 'all' | FeedbackSeverity)}
                aria-label="Lọc theo mức độ"
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                <option value="all">Tất cả mức độ</option>
                <option value="high">Khẩn cấp</option>
                <option value="medium">Cần khắc phục</option>
                <option value="low">Nhắc nhở</option>
              </select>
            </div>
          </div>

          {actionError && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{actionError}</span>
            </div>
          )}

          {/* Feedback Records List */}
          {loading ? (
            <div className="bg-white rounded-xl border border-slate-200 p-10 text-center">
              <Loader2 className="w-6 h-6 text-teal-700 animate-spin mx-auto" />
              <p className="mt-2 text-sm text-slate-600">Đang tải danh sách phản ánh 5S...</p>
            </div>
          ) : filteredRecords.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-10 text-center">
              <MessageSquareWarning className="w-9 h-9 text-slate-300 mx-auto" />
              <h2 className="mt-3 text-base font-semibold text-slate-900">
                {records.length === 0 ? 'Chưa có phản ánh 5S nào' : 'Không tìm thấy phản ánh phù hợp'}
              </h2>
              <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
                {records.length === 0
                  ? 'Nhấn "Tạo phản ánh mới" để ghi nhận tồn tại hiện trường kèm hình ảnh, Lab, khu vực 5S và vị trí tầng.'
                  : 'Thử thay đổi từ khóa tìm kiếm hoặc đặt lại bộ lọc để xem toàn bộ danh sách.'}
              </p>
              {records.length === 0 ? (
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  Tạo phản ánh đầu tiên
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
                const sevMeta = FEEDBACK_SEVERITY_META[item.severity];
                const statusMeta = FEEDBACK_STATUS_META[item.status];
                const canEditRecord = isAdmin || item.status !== 'resolved';
                const canDeleteRecord = isAdmin || item.reporterId === currentUserUid;
                const isBusy = busyRecordId === item.id;

                return (
                  <article
                    key={item.id}
                    data-testid="feedback-record-card"
                    className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-4"
                  >
                    {/* Top row: Title, Severity, Status, Actions */}
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 text-[11px] font-semibold border rounded ${sevMeta.tagClass}`}
                          >
                            {sevMeta.label}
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

                      {/* Actions */}
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEmailDraftForRecord(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 transition-colors"
                        >
                          <Mail className="w-3.5 h-3.5" />
                          Gửi mail Trưởng phòng
                        </button>

                        {canEditRecord && item.status === 'open' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleQuickStatus(item, 'in_progress')}
                            className="px-2.5 py-1.5 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 disabled:opacity-50 transition-colors"
                          >
                            Đang xử lý
                          </button>
                        )}

                        {canEditRecord && item.status !== 'resolved' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleQuickStatus(item, 'resolved')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 disabled:opacity-50 transition-colors"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Đã khắc phục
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
                            Sửa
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
                              aria-label={`Xóa phản ánh ${item.title}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-rose-700 bg-white border border-rose-200 rounded-lg hover:bg-rose-50 disabled:opacity-50 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Xóa
                            </button>
                          ))}
                      </div>
                    </div>

                    {/* Structured Metadata Bar */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 bg-slate-50 border border-slate-200/80 rounded-lg p-3 text-xs">
                      <div className="flex items-start gap-2 min-w-0">
                        <FlaskConical className="w-3.5 h-3.5 text-teal-700 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <span className="block text-[11px] text-slate-500">Lab</span>
                          <span className="font-semibold text-slate-900 break-words">
                            {item.lab}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-start gap-2 min-w-0">
                        <MapPin className="w-3.5 h-3.5 text-teal-700 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <span className="block text-[11px] text-slate-500">Khu vực 5S</span>
                          <span className="font-semibold text-slate-900 break-words">
                            <span className="font-mono">{item.areaCode}</span> — {item.areaName}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-start gap-2 min-w-0">
                        <Layers className="w-3.5 h-3.5 text-teal-700 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <span className="block text-[11px] text-slate-500">Vị trí tầng</span>
                          <span className="font-semibold text-slate-900 break-words">
                            {item.floor}
                            {item.locationDetail ? ` · ${item.locationDetail}` : ''}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-start gap-2 min-w-0">
                        <Clock className="w-3.5 h-3.5 text-teal-700 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <span className="block text-[11px] text-slate-500">
                            Thời gian phản ánh
                          </span>
                          <span className="font-semibold text-slate-900 font-mono tabular-nums">
                            {formatFeedbackDateTime(item.reportedAt)}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-start gap-2 min-w-0">
                        <User className="w-3.5 h-3.5 text-teal-700 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <span className="block text-[11px] text-slate-500">Người phản ánh</span>
                          <span className="font-semibold text-slate-900 break-words">
                            {item.reporterName}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Description */}
                    <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                      {item.description}
                    </p>

                    {/* Resolution Note */}
                    {item.resolutionNote && (
                      <div className="border-l-2 border-emerald-600 bg-emerald-50/60 px-3.5 py-2.5 rounded-r-lg">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800">
                          Ghi chú khắc phục
                        </p>
                        <p className="mt-0.5 text-xs text-emerald-950 whitespace-pre-line">
                          {item.resolutionNote}
                        </p>
                      </div>
                    )}

                    {/* Photos Strip */}
                    {item.images.length > 0 && (
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
                          Hình ảnh phản ánh ({item.images.length})
                        </p>
                        <div className="flex flex-wrap gap-2.5">
                          {item.images.map((src, idx) => (
                            <button
                              key={`${item.id}-img-${idx}`}
                              type="button"
                              onClick={() =>
                                setLightbox({
                                  images: item.images,
                                  index: idx,
                                  caption: `${item.title} · ${item.lab} · ${item.floor}`,
                                })
                              }
                              className="group relative h-28 w-36 sm:h-32 sm:w-44 rounded-lg border border-slate-200 overflow-hidden bg-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                              aria-label={`Xem ảnh phản ánh ${idx + 1}`}
                            >
                              <img
                                src={src}
                                alt={`${item.title} - ảnh ${idx + 1}`}
                                className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-150"
                              />
                              <span className="absolute bottom-1.5 right-1.5 p-1 rounded bg-slate-900/65 text-white opacity-90 group-hover:opacity-100">
                                <ZoomIn className="w-3.5 h-3.5" />
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {!isAdmin && item.status === 'resolved' && (
                      <div className="flex items-center gap-1.5 text-xs text-slate-500 pt-1 border-t border-slate-100">
                        <Lock className="w-3.5 h-3.5 text-slate-400" />
                        <span>Đã khắc phục — chỉ Quản trị viên có thể chỉnh sửa lại.</span>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
          onClick={() => {
            if (!saving) setModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="feedback-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90dvh] flex flex-col bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 shrink-0">
              <div>
                <h2 id="feedback-modal-title" className="text-base font-bold text-slate-900">
                  {editingRecord ? 'Cập nhật phản ánh 5S' : 'Tạo phản ánh hiện trường 5S'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Người ghi nhận:{' '}
                  <span className="font-medium text-slate-700">
                    {editingRecord ? editingRecord.reporterName : currentUserName || 'Nhân sự 5S'}
                  </span>
                </p>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => setModalOpen(false)}
                aria-label="Đóng hộp thoại phản ánh"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSubmitForm(e)}
              className="flex-1 min-h-0 flex flex-col"
            >
              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
                {formError && (
                  <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{formError}</span>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="fb-title"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Tiêu đề phản ánh <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="fb-title"
                    type="text"
                    required
                    maxLength={150}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="VD: Khay hóa chất chưa dán nhãn 5S và đặt chắn lối thoát hiểm"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="fb-area"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Khu vực 5S <span className="text-rose-600">*</span>
                    </label>
                    <select
                      id="fb-area"
                      required
                      value={areaId}
                      onChange={(e) => handleSelectAreaChange(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                    >
                      <option value="">-- Chọn khu vực 5S --</option>
                      {sortedAreas.map((area) => (
                        <option key={area.id} value={area.id}>
                          {area.code} — {area.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="fb-lab"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Lab <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="fb-lab"
                      type="text"
                      required
                      maxLength={100}
                      list="feedback-lab-suggestions"
                      value={lab}
                      onChange={(e) => setLab(e.target.value)}
                      placeholder="VD: Lab Hóa, Lab Vi sinh, Lab Cơ lý..."
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                    <datalist id="feedback-lab-suggestions">
                      {labOptions.map((opt) => (
                        <option key={opt} value={opt} />
                      ))}
                    </datalist>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="fb-floor"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Vị trí tầng <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="fb-floor"
                      type="text"
                      required
                      maxLength={60}
                      list="feedback-floor-suggestions"
                      value={floor}
                      onChange={(e) => setFloor(e.target.value)}
                      placeholder="VD: Tầng 1, Tầng 2, Tầng trệt (G)..."
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                    <datalist id="feedback-floor-suggestions">
                      {FLOOR_SUGGESTIONS.map((opt) => (
                        <option key={opt} value={opt} />
                      ))}
                    </datalist>
                  </div>

                  <div>
                    <label
                      htmlFor="fb-location-detail"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Vị trí cụ thể (tùy chọn)
                    </label>
                    <input
                      id="fb-location-detail"
                      type="text"
                      maxLength={150}
                      value={locationDetail}
                      onChange={(e) => setLocationDetail(e.target.value)}
                      placeholder="VD: Bàn chuẩn bị mẫu số 2, cạnh cửa kho"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className={canViewContent ? 'sm:col-span-6' : 'sm:col-span-7'}>
                    <label
                      htmlFor="fb-reported-at"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Thời gian phản ánh <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="fb-reported-at"
                      type="datetime-local"
                      required
                      value={reportedAt}
                      onChange={(e) => setReportedAt(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>

                  <div className={canViewContent ? 'sm:col-span-3' : 'sm:col-span-5'}>
                    <label
                      htmlFor="fb-severity"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Mức độ <span className="text-rose-600">*</span>
                    </label>
                    <select
                      id="fb-severity"
                      value={severity}
                      onChange={(e) => setSeverity(e.target.value as FeedbackSeverity)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                    >
                      <option value="high">Khẩn cấp</option>
                      <option value="medium">Cần khắc phục</option>
                      <option value="low">Nhắc nhở</option>
                    </select>
                  </div>

                  {canViewContent && (
                    <div className="sm:col-span-3">
                      <label
                        htmlFor="fb-status"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Trạng thái <span className="text-rose-600">*</span>
                      </label>
                      <select
                        id="fb-status"
                        value={status}
                        onChange={(e) => setStatus(e.target.value as FeedbackStatus)}
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                      >
                        <option value="open">Mới ghi nhận</option>
                        <option value="in_progress">Đang xử lý</option>
                        <option value="resolved">Đã khắc phục</option>
                      </select>
                    </div>
                  )}
                </div>

                {/* Notify Email Field (Department Head Google or Company Email) */}
                <div>
                  <label
                    htmlFor="fb-notify-email"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Gửi đến Trưởng phòng
                  </label>
                  <input
                    id="fb-notify-email"
                    type="email"
                    maxLength={120}
                    value={notifyEmail}
                    onChange={(e) => setNotifyEmail(e.target.value)}
                    placeholder="vutha@case-smq.vn hoặc truongphong@gmail.com"
                    className="w-full px-3 py-2 font-mono text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Sau khi lưu, hệ thống sẽ tạo sẵn nội dung email gửi đến địa chỉ này.
                  </p>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label
                      htmlFor="fb-description"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Mô tả chi tiết hiện trạng <span className="text-rose-600">*</span>
                    </label>
                    <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                      {description.length}/{MAX_DESCRIPTION_LENGTH}
                    </span>
                  </div>
                  <textarea
                    id="fb-description"
                    required
                    rows={4}
                    maxLength={MAX_DESCRIPTION_LENGTH}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Mô tả rõ tình trạng vi phạm 5S, vị trí phát hiện và yêu cầu khắc phục..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 resize-y"
                  />
                </div>

                {canViewContent && (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label
                        htmlFor="fb-resolution"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        Ghi chú khắc phục (tùy chọn)
                      </label>
                      <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                        {resolutionNote.length}/{MAX_RESOLUTION_NOTE_LENGTH}
                      </span>
                    </div>
                    <textarea
                      id="fb-resolution"
                      rows={2}
                      maxLength={MAX_RESOLUTION_NOTE_LENGTH}
                      value={resolutionNote}
                      onChange={(e) => setResolutionNote(e.target.value)}
                      placeholder="Ghi nhận biện pháp đã xử lý, người thực hiện hoặc thời hạn hoàn tất..."
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 resize-y"
                    />
                  </div>
                )}

                {/* Photo Upload Section */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-semibold text-slate-700">
                      Hình ảnh hiện trường ({images.length}/{MAX_FEEDBACK_IMAGES})
                    </span>
                    {images.length < MAX_FEEDBACK_IMAGES && (
                      <button
                        type="button"
                        disabled={uploadingPhoto || saving}
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 disabled:opacity-50 transition-colors"
                      >
                        {uploadingPhoto ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Camera className="w-3.5 h-3.5" />
                        )}
                        {uploadingPhoto ? 'Đang nén ảnh...' : 'Tải ảnh / Chụp ảnh'}
                      </button>
                    )}
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    aria-label="Chọn hình ảnh phản ánh"
                    onChange={(e) => void handlePhotoFilesSelected(e.target.files)}
                    className="hidden"
                  />

                  {images.length === 0 ? (
                    <button
                      type="button"
                      disabled={uploadingPhoto || saving}
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full flex flex-col items-center justify-center gap-1.5 py-6 px-4 border border-dashed border-slate-300 rounded-lg bg-slate-50/70 hover:bg-slate-100/70 text-slate-500 transition-colors"
                    >
                      <Camera className="w-5 h-5 text-slate-400" />
                      <span className="text-xs font-medium text-slate-700">
                        Nhấn để chụp hoặc tải lên tối đa {MAX_FEEDBACK_IMAGES} ảnh hiện trường
                      </span>
                      <span className="text-[11px] text-slate-400">
                        Ảnh được tự động tối ưu dung lượng khi lưu lên hệ thống
                      </span>
                    </button>
                  ) : (
                    <div className="grid grid-cols-3 gap-2.5">
                      {images.map((src, idx) => (
                        <div
                          key={`upload-img-${idx}`}
                          className="relative aspect-[4/3] rounded-lg border border-slate-200 overflow-hidden bg-slate-100"
                        >
                          <img
                            src={src}
                            alt={`Ảnh tải lên ${idx + 1}`}
                            className="h-full w-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => handleRemoveImage(idx)}
                            aria-label={`Gỡ ảnh ${idx + 1}`}
                            className="absolute top-1.5 right-1.5 p-1 rounded-md bg-slate-900/75 text-white hover:bg-rose-600 transition-colors"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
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
                  {editingRecord ? 'Cập nhật phản ánh' : 'Lưu & Tạo email gửi Trưởng phòng'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Email Department Head Notification Modal (supports Company Mail & Gmail Web) */}
      {emailDraft && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
          onClick={() => setEmailDraft(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="email-draft-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[90dvh] flex flex-col bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700 border border-teal-200">
                  <Mail className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 id="email-draft-modal-title" className="text-base font-bold text-slate-900">
                    Gửi nội dung phản ánh đến Trưởng phòng
                  </h2>
                  <p className="text-xs text-slate-500">
                    Hỗ trợ gửi qua phần mềm mail công ty (Outlook/Mail) hoặc Gmail Web
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEmailDraft(null)}
                aria-label="Đóng hộp thoại gửi email"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="mail-draft-to"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Đến (Email Google hoặc Công ty) <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="mail-draft-to"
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
                    htmlFor="mail-draft-cc"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    CC (tùy chọn)
                  </label>
                  <input
                    id="mail-draft-cc"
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
                  htmlFor="mail-draft-subject"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Tiêu đề email
                </label>
                <input
                  id="mail-draft-subject"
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
                  htmlFor="mail-draft-body"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Nội dung phản ánh
                </label>
                <textarea
                  id="mail-draft-body"
                  rows={8}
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
                  <span>Vui lòng nhập địa chỉ email người nhận hợp lệ trước khi gửi.</span>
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
                    Đã sao chép nội dung
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Sao chép nội dung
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
          aria-label="Xem ảnh phản ánh cỡ lớn"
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
                    key={`lb-btn-${idx}`}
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
