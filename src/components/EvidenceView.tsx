import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Loader2,
  Lock,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  EvidenceCategoryId,
  EvidenceCategoryPhotos,
  EvidenceEntry,
  FiveSState,
} from '../types/fiveS';
import {
  EVIDENCE_CATEGORIES,
  buildEvidenceEntry,
  countEvidencePhotos,
  createEmptyCategoryPhotos,
  normalizeEvidenceCategories,
} from '../utils/evidenceLogic';
import { createStorageKey, formatMonthLabel } from '../utils/fiveSLogic';
import { compressEvidenceImageFile } from '../utils/storage';

interface EvidenceViewProps {
  state: FiveSState;
  monthKey: string;
  selectedAreaId: string;
  canEditArea: (areaId: string) => boolean;
  canEvaluateEvidence: boolean;
  isScopedAuditor: boolean;
  onChangeMonth: (monthKey: string) => void;
  onSelectArea: (areaId: string) => void;
  onSaveEvidence: (entry: EvidenceEntry) => void;
  onSaveEvaluation: (params: {
    monthKey: string;
    areaId: string;
    confirmer: string;
    notes: string;
  }) => void;
  onOpenBhvs: (areaId: string) => void;
}

type CategoryMap = Record<EvidenceCategoryId, EvidenceCategoryPhotos>;

export function EvidenceView({
  state,
  monthKey,
  selectedAreaId,
  canEditArea,
  canEvaluateEvidence,
  isScopedAuditor,
  onChangeMonth,
  onSelectArea,
  onSaveEvidence,
  onSaveEvaluation,
  onOpenBhvs,
}: EvidenceViewProps) {
  const selectedArea =
    state.areas.find((a) => a.id === selectedAreaId) ?? state.areas[0] ?? null;
  const storageKey = selectedArea ? createStorageKey(monthKey, selectedArea.id) : '';
  const existing = storageKey ? state.evidence[storageKey] : undefined;
  const canEditCurrentArea = selectedArea ? canEditArea(selectedArea.id) : false;

  const [categories, setCategories] = useState<CategoryMap>(() =>
    normalizeEvidenceCategories(existing),
  );
  const [capturedAt, setCapturedAt] = useState('');
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);
  const [lastSavedSlot, setLastSavedSlot] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  // Admin / Supervisor-only evaluation fields
  const [confirmer, setConfirmer] = useState('');
  const [notes, setNotes] = useState('');
  const [evalError, setEvalError] = useState('');
  const [evalSavedNotice, setEvalSavedNotice] = useState(false);

  const photosDirtyRef = useRef(false);
  const evalDirtyRef = useRef(false);
  const categoriesRef = useRef(categories);
  categoriesRef.current = categories;
  const capturedAtRef = useRef(capturedAt);
  capturedAtRef.current = capturedAt;
  const confirmerRef = useRef(confirmer);
  confirmerRef.current = confirmer;
  const notesRef = useRef(notes);
  notesRef.current = notes;

  // Reset form notices and dirty flags only when switching area, month, or evaluation role
  useEffect(() => {
    photosDirtyRef.current = false;
    evalDirtyRef.current = false;
    setCategories(normalizeEvidenceCategories(existing));
    setCapturedAt(existing?.capturedAt || `${monthKey}-03`);
    setConfirmer(canEvaluateEvidence ? (existing?.confirmer ?? '') : '');
    setNotes(canEvaluateEvidence ? (existing?.notes ?? '') : '');
    setUploadingSlot(null);
    setLastSavedSlot(null);
    setUploadError('');
    setSavedNotice(false);
    setEvalError('');
    setEvalSavedNotice(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey, monthKey, canEvaluateEvidence]);

  // Hydrate updates from cloud/state for the active key without wiping notices or unsaved edits
  useEffect(() => {
    if (!photosDirtyRef.current) {
      setCategories(normalizeEvidenceCategories(existing));
      setCapturedAt(existing?.capturedAt || `${monthKey}-03`);
    }
    if (!evalDirtyRef.current) {
      setConfirmer(canEvaluateEvidence ? (existing?.confirmer ?? '') : '');
      setNotes(canEvaluateEvidence ? (existing?.notes ?? '') : '');
    }
  }, [existing, monthKey, canEvaluateEvidence]);

  const handleFileUpload = async (
    file: File | undefined,
    inputEl: HTMLInputElement | null,
    catId: EvidenceCategoryId,
    slot: 'before' | 'after',
  ) => {
    if (!file || !canEditCurrentArea || !selectedArea) {
      if (inputEl) inputEl.value = '';
      return;
    }
    const slotKey = `${catId}-${slot}`;
    setUploadError('');
    setUploadingSlot(slotKey);
    try {
      const compressed = await compressEvidenceImageFile(file);
      const latestCats = categoriesRef.current;
      const nextCategories: CategoryMap = {
        ...latestCats,
        [catId]: {
          ...(latestCats[catId] ?? createEmptyCategoryPhotos()),
          [slot === 'before' ? 'beforeImage' : 'afterImage']: compressed,
        },
      };
      categoriesRef.current = nextCategories;
      setCategories(nextCategories);
      photosDirtyRef.current = false;
      onSaveEvidence(
        buildEvidenceEntry({
          id: storageKey,
          monthKey,
          areaId: selectedArea.id,
          categories: nextCategories,
          capturedAt: capturedAtRef.current || `${monthKey}-01`,
          confirmer: canEvaluateEvidence ? confirmerRef.current.trim() : '',
          notes: canEvaluateEvidence ? notesRef.current.trim() : '',
        }),
      );
      setSavedNotice(true);
      setLastSavedSlot(slotKey);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Không thể xử lý tệp hình ảnh từ thiết bị.',
      );
    } finally {
      setUploadingSlot((curr) => (curr === slotKey ? null : curr));
      if (inputEl) {
        inputEl.value = '';
      }
    }
  };

  const handleRemoveImage = (catId: EvidenceCategoryId, slot: 'before' | 'after') => {
    if (!canEditCurrentArea || !selectedArea) return;
    const latestCats = categoriesRef.current;
    const nextCategories: CategoryMap = {
      ...latestCats,
      [catId]: {
        ...(latestCats[catId] ?? createEmptyCategoryPhotos()),
        [slot === 'before' ? 'beforeImage' : 'afterImage']: '',
      },
    };
    categoriesRef.current = nextCategories;
    setCategories(nextCategories);
    photosDirtyRef.current = false;
    onSaveEvidence(
      buildEvidenceEntry({
        id: storageKey,
        monthKey,
        areaId: selectedArea.id,
        categories: nextCategories,
        capturedAt: capturedAtRef.current || `${monthKey}-01`,
        confirmer: canEvaluateEvidence ? confirmerRef.current.trim() : '',
        notes: canEvaluateEvidence ? notesRef.current.trim() : '',
      }),
    );
    setSavedNotice(true);
    setLastSavedSlot(null);
  };

  const handleCaptionChange = (
    catId: EvidenceCategoryId,
    slot: 'before' | 'after',
    value: string,
  ) => {
    if (!canEditCurrentArea) return;
    photosDirtyRef.current = true;
    setCategories((prev) => ({
      ...prev,
      [catId]: {
        ...(prev[catId] ?? createEmptyCategoryPhotos()),
        [slot === 'before' ? 'beforeCaption' : 'afterCaption']: value,
      },
    }));
    setSavedNotice(false);
    setLastSavedSlot(null);
  };

  const handleSubmitPhotos = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedArea || !canEditCurrentArea) return;
    setUploadError('');
    photosDirtyRef.current = false;
    onSaveEvidence(
      buildEvidenceEntry({
        id: storageKey,
        monthKey,
        areaId: selectedArea.id,
        categories,
        capturedAt: capturedAt || `${monthKey}-01`,
        confirmer: canEvaluateEvidence ? confirmer.trim() : '',
        notes: canEvaluateEvidence ? notes.trim() : '',
      }),
    );
    setSavedNotice(true);
  };

  const handleSubmitEvaluation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedArea || !canEvaluateEvidence) return;
    if (!confirmer.trim() && !notes.trim()) {
      setEvalError('Vui lòng nhập họ tên Trưởng Labo hoặc ghi chú đánh giá trước khi lưu.');
      return;
    }
    setEvalError('');
    evalDirtyRef.current = false;
    onSaveEvaluation({
      monthKey,
      areaId: selectedArea.id,
      confirmer: confirmer.trim(),
      notes: notes.trim(),
    });
    setEvalSavedNotice(true);
  };

  if (!selectedArea) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-sm text-slate-600">
        Chưa có khu vực kiểm tra nào để lưu trữ minh chứng.
      </div>
    );
  }

  const currentCounts = countEvidencePhotos({
    ...existing,
    id: storageKey,
    monthKey,
    areaId: selectedArea.id,
    beforeImage: categories.overview.beforeImage,
    afterImage: categories.overview.afterImage,
    beforeCaption: categories.overview.beforeCaption,
    afterCaption: categories.overview.afterCaption,
    categories,
    confirmer: '',
    capturedAt,
    notes: '',
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-slate-500">
            <span className="font-semibold text-teal-800">MINH CHỨNG 5S</span> · 3 thể loại Trước /
            Sau 5S · Tự động hiển thị tại <span className="font-mono">BHVS 002/1!B48:AF54</span>
            {canEvaluateEvidence ? ' kèm đánh giá Trưởng Labo' : ''}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Kho ảnh minh chứng Trước / Sau 5S
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            aria-label="Chọn tháng minh chứng"
            type="month"
            value={monthKey}
            onChange={(e) => e.target.value && onChangeMonth(e.target.value)}
            className="px-3 py-1.5 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
          <button
            type="button"
            onClick={() => onOpenBhvs(selectedArea.id)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 whitespace-nowrap"
          >
            Xem trên BHVS 002/1
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Area Selector Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {state.areas.map((area) => {
          const isSelected = area.id === selectedArea.id;
          const isAssigned = canEditArea(area.id);
          const areaStats = countEvidencePhotos(
            state.evidence[createStorageKey(monthKey, area.id)],
          );
          return (
            <button
              key={area.id}
              type="button"
              onClick={() => onSelectArea(area.id)}
              className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                isSelected
                  ? 'bg-teal-700 text-white border-teal-700'
                  : isScopedAuditor && isAssigned
                    ? 'bg-teal-50/70 text-teal-900 border-teal-200 hover:bg-teal-50'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <span className="font-mono">{area.code}</span> · {area.name}
              <span className="ml-1.5 font-mono text-[11px] opacity-85">
                ({areaStats.uploadedSlots}/{areaStats.totalSlots} ảnh)
              </span>
              {isScopedAuditor && !isAssigned ? ' · Chỉ xem' : ''}
            </button>
          );
        })}
      </div>

      {/* 3-Category Before / After 5S Photo Workspace */}
      <form
        onSubmit={handleSubmitPhotos}
        className="bg-white border border-slate-200 rounded-xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {selectedArea.code} — {selectedArea.name}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Kỳ theo dõi: {formatMonthLabel(monthKey)} · Phụ trách: {selectedArea.supervisor} · Đã
              tải{' '}
              <strong className="font-mono text-slate-800">
                {currentCounts.uploadedSlots}/{currentCounts.totalSlots}
              </strong>{' '}
              ảnh ({currentCounts.completedPairs}/{currentCounts.totalPairs} thể loại đủ Trước &amp;
              Sau)
            </p>
          </div>
          {savedNotice && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="w-4 h-4" />
              Đã lưu ảnh minh chứng và đồng bộ BHVS 002/1!B48:AF54
            </span>
          )}
        </div>

        {!canEditCurrentArea && (
          <div className="px-6 py-2.5 bg-amber-50/80 border-b border-amber-200 flex items-center gap-2 text-xs text-amber-900">
            <Lock className="w-3.5 h-3.5 shrink-0 text-amber-700" />
            <span>
              {isScopedAuditor
                ? `Khu vực ${selectedArea.code} ngoài phạm vi được phân công — bạn chỉ có quyền xem ảnh minh chứng (không thể tải ảnh hoặc chỉnh sửa).`
                : 'Chế độ chỉ xem — bạn không có quyền tải ảnh hoặc chỉnh sửa minh chứng.'}
            </span>
          </div>
        )}

        {uploadError && (
          <p
            role="alert"
            className="px-6 py-2.5 bg-red-50 border-b border-red-200 text-xs font-medium text-red-700"
          >
            {uploadError}
          </p>
        )}

        <div className="p-6 space-y-6">
          {/* Capture Date Metadata */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                3 thể loại hình chụp Trước / Sau 5S theo quy chuẩn khu vực
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Mỗi khu vực lưu đầy đủ: (1) Tổng quan khu vực phụ trách, (2) Thiết bị/dụng cụ, và
                (3) Cơ sở hạ tầng.
              </p>
            </div>
            <div className="w-full sm:w-52 shrink-0">
              <label htmlFor="ev-date" className="block text-xs font-semibold text-slate-700 mb-1">
                Ngày chụp ảnh 5S
              </label>
              <input
                id="ev-date"
                type="date"
                disabled={!canEditCurrentArea}
                value={capturedAt}
                onChange={(e) => {
                  photosDirtyRef.current = true;
                  setCapturedAt(e.target.value);
                  setSavedNotice(false);
                }}
                className="w-full px-3 py-1.5 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 disabled:bg-slate-50 disabled:text-slate-600 disabled:cursor-not-allowed"
              />
            </div>
          </div>

          {/* Three Standardized Categories */}
          <div className="space-y-6">
            {EVIDENCE_CATEGORIES.map((cat) => {
              const catPhotos = categories[cat.id] ?? createEmptyCategoryPhotos();
              const catStat = currentCounts.perCategory[cat.id];
              const beforeKey = `${cat.id}-before`;
              const afterKey = `${cat.id}-after`;

              return (
                <section
                  key={cat.id}
                  data-testid={`evidence-category-${cat.id}`}
                  className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50/40"
                >
                  <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900">{cat.label}</h4>
                      <p className="text-xs text-slate-500 mt-0.5">{cat.hint}</p>
                    </div>
                    <span
                      className={`text-xs font-mono font-semibold ${
                        catStat.count === 2
                          ? 'text-teal-700'
                          : catStat.count === 1
                            ? 'text-amber-700'
                            : 'text-slate-400'
                      }`}
                    >
                      {catStat.count}/2 ảnh
                    </span>
                  </div>

                  <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-6 bg-white">
                    {/* Before 5S */}
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
                        <span className="text-xs font-semibold uppercase tracking-wider text-slate-700 whitespace-nowrap">
                          Ảnh Trước 5S
                        </span>
                        {canEditCurrentArea && (
                          <div className="flex items-center gap-2.5 shrink-0">
                            {lastSavedSlot === beforeKey && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 whitespace-nowrap">
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                Đã lưu ảnh
                              </span>
                            )}
                            <label
                              htmlFor={`ev-file-${beforeKey}`}
                              className={`inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-900 cursor-pointer whitespace-nowrap ${
                                uploadingSlot === beforeKey ? 'opacity-50 pointer-events-none' : ''
                              }`}
                            >
                              <Upload className="w-3.5 h-3.5 shrink-0" />
                              Tải ảnh lên
                            </label>
                            {catPhotos.beforeImage && (
                              <button
                                type="button"
                                onClick={() => handleRemoveImage(cat.id, 'before')}
                                aria-label={`Xóa ảnh Trước 5S — ${cat.label}`}
                                className="text-xs text-slate-400 hover:text-red-700"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <input
                              id={`ev-file-${beforeKey}`}
                              type="file"
                              accept="image/*"
                              disabled={uploadingSlot === beforeKey}
                              aria-label={`Chọn tệp ảnh Trước 5S — ${cat.label}`}
                              onChange={(e) => {
                                const inputEl = e.currentTarget;
                                const chosen = inputEl.files?.[0];
                                void handleFileUpload(chosen, inputEl, cat.id, 'before');
                              }}
                              className="sr-only"
                            />
                          </div>
                        )}
                      </div>

                      <div
                        className={`w-full aspect-[16/9] min-h-[168px] sm:min-h-[190px] rounded-lg border overflow-hidden flex items-center justify-center relative ${
                          catPhotos.beforeImage
                            ? 'border-slate-200 bg-slate-100/70'
                            : 'border-dashed border-slate-300 bg-slate-50'
                        }`}
                      >
                        {uploadingSlot === beforeKey ? (
                          <div className="text-center p-5 text-teal-800">
                            <Loader2 className="w-5 h-5 mx-auto mb-1.5 animate-spin text-teal-700" />
                            <span className="block text-xs font-medium">
                              Đang xử lý &amp; lưu ảnh...
                            </span>
                          </div>
                        ) : catPhotos.beforeImage ? (
                          <img
                            src={catPhotos.beforeImage}
                            alt={`Ảnh Trước 5S (${cat.shortLabel}) của ${selectedArea.name}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-contain"
                          />
                        ) : canEditCurrentArea ? (
                          <label
                            htmlFor={`ev-file-${beforeKey}`}
                            className="w-full h-full flex flex-col items-center justify-center text-center p-5 text-slate-500 hover:text-teal-800 cursor-pointer"
                          >
                            <Upload className="w-5 h-5 mx-auto mb-1.5 text-slate-400" />
                            <span className="block text-xs font-medium">
                              Tải ảnh Trước 5S ({cat.shortLabel})
                            </span>
                            <span className="block text-[11px] text-slate-400 mt-0.5">
                              Chụp hoặc chọn từ điện thoại / máy tính
                            </span>
                          </label>
                        ) : (
                          <span className="text-xs text-slate-400">Chưa có ảnh Trước 5S</span>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor={`ev-${cat.id}-before-caption`}
                          className="block text-xs font-medium text-slate-600 mb-1"
                        >
                          Mô tả hiện trạng Trước 5S
                        </label>
                        <input
                          id={`ev-${cat.id}-before-caption`}
                          type="text"
                          disabled={!canEditCurrentArea}
                          value={catPhotos.beforeCaption}
                          onChange={(e) => handleCaptionChange(cat.id, 'before', e.target.value)}
                          placeholder={
                            canEditCurrentArea ? `Mô tả Trước 5S (${cat.shortLabel})...` : 'Chưa có mô tả'
                          }
                          className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 disabled:bg-slate-50 disabled:text-slate-600 disabled:cursor-not-allowed"
                        />
                      </div>
                    </div>

                    {/* After 5S */}
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
                        <span className="text-xs font-semibold uppercase tracking-wider text-teal-800 whitespace-nowrap">
                          Ảnh Sau 5S
                        </span>
                        {canEditCurrentArea && (
                          <div className="flex items-center gap-2.5 shrink-0">
                            {lastSavedSlot === afterKey && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 whitespace-nowrap">
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                Đã lưu ảnh
                              </span>
                            )}
                            <label
                              htmlFor={`ev-file-${afterKey}`}
                              className={`inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-900 cursor-pointer whitespace-nowrap ${
                                uploadingSlot === afterKey ? 'opacity-50 pointer-events-none' : ''
                              }`}
                            >
                              <Upload className="w-3.5 h-3.5 shrink-0" />
                              Tải ảnh lên
                            </label>
                            {catPhotos.afterImage && (
                              <button
                                type="button"
                                onClick={() => handleRemoveImage(cat.id, 'after')}
                                aria-label={`Xóa ảnh Sau 5S — ${cat.label}`}
                                className="text-xs text-slate-400 hover:text-red-700"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <input
                              id={`ev-file-${afterKey}`}
                              type="file"
                              accept="image/*"
                              disabled={uploadingSlot === afterKey}
                              aria-label={`Chọn tệp ảnh Sau 5S — ${cat.label}`}
                              onChange={(e) => {
                                const inputEl = e.currentTarget;
                                const chosen = inputEl.files?.[0];
                                void handleFileUpload(chosen, inputEl, cat.id, 'after');
                              }}
                              className="sr-only"
                            />
                          </div>
                        )}
                      </div>

                      <div
                        className={`w-full aspect-[16/9] min-h-[168px] sm:min-h-[190px] rounded-lg border overflow-hidden flex items-center justify-center relative ${
                          catPhotos.afterImage
                            ? 'border-slate-200 bg-slate-100/70'
                            : 'border-dashed border-slate-300 bg-slate-50'
                        }`}
                      >
                        {uploadingSlot === afterKey ? (
                          <div className="text-center p-5 text-teal-800">
                            <Loader2 className="w-5 h-5 mx-auto mb-1.5 animate-spin text-teal-700" />
                            <span className="block text-xs font-medium">
                              Đang xử lý &amp; lưu ảnh...
                            </span>
                          </div>
                        ) : catPhotos.afterImage ? (
                          <img
                            src={catPhotos.afterImage}
                            alt={`Ảnh Sau 5S (${cat.shortLabel}) của ${selectedArea.name}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-contain"
                          />
                        ) : canEditCurrentArea ? (
                          <label
                            htmlFor={`ev-file-${afterKey}`}
                            className="w-full h-full flex flex-col items-center justify-center text-center p-5 text-slate-500 hover:text-teal-800 cursor-pointer"
                          >
                            <Upload className="w-5 h-5 mx-auto mb-1.5 text-slate-400" />
                            <span className="block text-xs font-medium">
                              Tải ảnh Sau 5S ({cat.shortLabel})
                            </span>
                            <span className="block text-[11px] text-slate-400 mt-0.5">
                              Chụp cùng góc để đối chiếu cải tiến
                            </span>
                          </label>
                        ) : (
                          <span className="text-xs text-slate-400">Chưa có ảnh Sau 5S</span>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor={`ev-${cat.id}-after-caption`}
                          className="block text-xs font-medium text-slate-600 mb-1"
                        >
                          Mô tả kết quả Sau 5S
                        </label>
                        <input
                          id={`ev-${cat.id}-after-caption`}
                          type="text"
                          disabled={!canEditCurrentArea}
                          value={catPhotos.afterCaption}
                          onChange={(e) => handleCaptionChange(cat.id, 'after', e.target.value)}
                          placeholder={
                            canEditCurrentArea ? `Mô tả Sau 5S (${cat.shortLabel})...` : 'Chưa có mô tả'
                          }
                          className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 disabled:bg-slate-50 disabled:text-slate-600 disabled:cursor-not-allowed"
                        />
                      </div>
                    </div>
                  </div>
                </section>
              );
            })}
          </div>

          {canEditCurrentArea && (
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="submit"
                className="px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap"
              >
                Lưu ảnh minh chứng 5S &amp; đồng bộ BHVS 002/1
              </button>
            </div>
          )}
        </div>
      </form>

      {/* Isolated Trưởng Labo Confirmation & Evaluation Notes — STRICTLY Admin & Supervisor ONLY */}
      {canEvaluateEvidence && (
        <form
          onSubmit={handleSubmitEvaluation}
          data-testid="evidence-evaluation-section"
          className="bg-white border border-slate-200 rounded-xl overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-slate-200 bg-indigo-50/60 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-indigo-700 mt-0.5 shrink-0" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Xác nhận của Trưởng Labo &amp; Ghi chú đánh giá
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Chỉ tài khoản <strong>Quản trị</strong> và <strong>Giám sát</strong> mới thấy,
                  nhập và lưu nội dung xác nhận/đánh giá cho khu vực {selectedArea.code}.
                </p>
              </div>
            </div>
            {evalSavedNotice && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="w-4 h-4" />
                Đã lưu đánh giá Trưởng Labo
              </span>
            )}
          </div>

          <div className="p-6 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="ev-confirmer"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Xác nhận của Trưởng Labo
                </label>
                <input
                  id="ev-confirmer"
                  type="text"
                  maxLength={120}
                  value={confirmer}
                  onChange={(e) => {
                    evalDirtyRef.current = true;
                    setConfirmer(e.target.value);
                    setEvalSavedNotice(false);
                    setEvalError('');
                  }}
                  placeholder="Họ tên Trưởng Labo xác nhận"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>

              <div className="md:col-span-2">
                <label
                  htmlFor="ev-notes"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Ghi chú đánh giá
                </label>
                <input
                  id="ev-notes"
                  type="text"
                  maxLength={500}
                  value={notes}
                  onChange={(e) => {
                    evalDirtyRef.current = true;
                    setNotes(e.target.value);
                    setEvalSavedNotice(false);
                    setEvalError('');
                  }}
                  placeholder="Nhận xét cải tiến, mức độ đạt chuẩn 5S hoặc kiến nghị khắc phục..."
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>
            </div>

            {evalError && (
              <p role="alert" className="text-xs font-medium text-red-700">
                {evalError}
              </p>
            )}

            <div className="flex items-center justify-end pt-1">
              <button
                type="submit"
                className="px-5 py-2.5 text-sm font-semibold text-white bg-indigo-700 rounded-lg hover:bg-indigo-800 whitespace-nowrap"
              >
                Lưu xác nhận Trưởng Labo &amp; đánh giá
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
