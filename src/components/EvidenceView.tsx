import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, CheckCircle2, Lock, Trash2, Upload } from 'lucide-react';
import type { EvidenceEntry, FiveSState } from '../types/fiveS';
import { createStorageKey, formatMonthLabel } from '../utils/fiveSLogic';
import { compressImageFile } from '../utils/storage';

interface EvidenceViewProps {
  state: FiveSState;
  monthKey: string;
  selectedAreaId: string;
  canEditArea: (areaId: string) => boolean;
  isScopedAuditor: boolean;
  onChangeMonth: (monthKey: string) => void;
  onSelectArea: (areaId: string) => void;
  onSaveEvidence: (entry: EvidenceEntry) => void;
  onOpenBhvs: (areaId: string) => void;
}

export function EvidenceView({
  state,
  monthKey,
  selectedAreaId,
  canEditArea,
  isScopedAuditor,
  onChangeMonth,
  onSelectArea,
  onSaveEvidence,
  onOpenBhvs,
}: EvidenceViewProps) {
  const selectedArea =
    state.areas.find((a) => a.id === selectedAreaId) ?? state.areas[0] ?? null;
  const storageKey = selectedArea ? createStorageKey(monthKey, selectedArea.id) : '';
  const existing = storageKey ? state.evidence[storageKey] : undefined;
  const canEditCurrentArea = selectedArea ? canEditArea(selectedArea.id) : false;

  const [beforeImage, setBeforeImage] = useState('');
  const [afterImage, setAfterImage] = useState('');
  const [beforeCaption, setBeforeCaption] = useState('');
  const [afterCaption, setAfterCaption] = useState('');
  const [confirmer, setConfirmer] = useState('');
  const [capturedAt, setCapturedAt] = useState('');
  const [notes, setNotes] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  const beforeInputRef = useRef<HTMLInputElement>(null);
  const afterInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setBeforeImage(existing?.beforeImage ?? '');
    setAfterImage(existing?.afterImage ?? '');
    setBeforeCaption(existing?.beforeCaption ?? '');
    setAfterCaption(existing?.afterCaption ?? '');
    setConfirmer(existing?.confirmer ?? '');
    setCapturedAt(existing?.capturedAt ?? `${monthKey}-03`);
    setNotes(existing?.notes ?? '');
    setUploadError('');
    setSavedNotice(false);
  }, [storageKey, existing, monthKey]);

  const handleFileUpload = async (
    file: File | undefined,
    slot: 'before' | 'after',
  ) => {
    if (!file || !canEditCurrentArea) return;
    setUploadError('');
    try {
      const compressed = await compressImageFile(file);
      if (slot === 'before') {
        setBeforeImage(compressed);
      } else {
        setAfterImage(compressed);
      }
      setSavedNotice(false);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Không thể xử lý tệp hình ảnh.');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedArea || !canEditCurrentArea) return;
    if (!confirmer.trim()) {
      setUploadError('Vui lòng nhập họ tên Trưởng Labo.');
      return;
    }
    setUploadError('');
    onSaveEvidence({
      id: storageKey,
      monthKey,
      areaId: selectedArea.id,
      beforeImage,
      afterImage,
      beforeCaption: beforeCaption.trim(),
      afterCaption: afterCaption.trim(),
      confirmer: confirmer.trim(),
      capturedAt: capturedAt || `${monthKey}-01`,
      notes: notes.trim(),
    });
    setSavedNotice(true);
  };

  if (!selectedArea) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-sm text-slate-600">
        Chưa có khu vực kiểm tra nào để lưu trữ minh chứng.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-slate-500">
            <span className="font-semibold text-teal-800">MINH CHỨNG 5S</span> · Tự động hiển thị tại <span className="font-mono">BHVS 002/1!B48:AF54</span> kèm Người xác nhận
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
          const hasPhoto = Boolean(
            state.evidence[createStorageKey(monthKey, area.id)]?.beforeImage ||
              state.evidence[createStorageKey(monthKey, area.id)]?.afterImage,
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
              {hasPhoto ? ' (Đã có ảnh)' : ' (Chưa có ảnh)'}
              {isScopedAuditor && !isAssigned ? ' · Chỉ xem' : ''}
            </button>
          );
        })}
      </div>

      {/* Editor Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {selectedArea.code} — {selectedArea.name}
            </h2>
            <p className="text-xs text-slate-500">
              Kỳ theo dõi: {formatMonthLabel(monthKey)} · Phụ trách: {selectedArea.supervisor}
            </p>
          </div>
          {savedNotice && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="w-4 h-4" />
              Đã lưu và đồng bộ vào BHVS 002/1!B48:AF54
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

        <div className="p-6 space-y-6">
          {/* Before / After Image Upload Slots */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Before 5S */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900">Ảnh Trước 5S</span>
                {canEditCurrentArea && (
                  <>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => beforeInputRef.current?.click()}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-900"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        Tải ảnh lên
                      </button>
                      {beforeImage && (
                        <button
                          type="button"
                          onClick={() => {
                            setBeforeImage('');
                            setSavedNotice(false);
                          }}
                          aria-label="Xóa ảnh Trước 5S"
                          className="text-xs text-slate-400 hover:text-red-700"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <input
                      ref={beforeInputRef}
                      type="file"
                      accept="image/*"
                      aria-label="Chọn tệp ảnh Trước 5S"
                      onChange={(e) => handleFileUpload(e.target.files?.[0], 'before')}
                      className="hidden"
                    />
                  </>
                )}
              </div>

              <div className="aspect-[16/9] rounded-lg border border-dashed border-slate-300 bg-slate-50 overflow-hidden flex items-center justify-center">
                {beforeImage ? (
                  <img
                    src={beforeImage}
                    alt={`Ảnh Trước 5S của ${selectedArea.name}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : canEditCurrentArea ? (
                  <button
                    type="button"
                    onClick={() => beforeInputRef.current?.click()}
                    className="text-center p-6 text-slate-500 hover:text-teal-800"
                  >
                    <Upload className="w-6 h-6 mx-auto mb-2 text-slate-400" />
                    <span className="block text-xs font-medium">
                      Nhấn để tải ảnh hiện trạng Trước 5S
                    </span>
                    <span className="block text-[11px] text-slate-400 mt-1">
                      Hỗ trợ JPG, PNG, WebP (tự động nén rõ nét)
                    </span>
                  </button>
                ) : (
                  <span className="text-xs text-slate-400">Chưa có ảnh Trước 5S</span>
                )}
              </div>

              <div>
                <label htmlFor="ev-before-caption" className="block text-xs font-medium text-slate-600 mb-1">
                  Mô tả hiện trạng Trước 5S
                </label>
                <input
                  id="ev-before-caption"
                  type="text"
                  disabled={!canEditCurrentArea}
                  value={beforeCaption}
                  onChange={(e) => {
                    setBeforeCaption(e.target.value);
                    setSavedNotice(false);
                  }}
                  placeholder={
                    canEditCurrentArea
                      ? 'Ví dụ: Dụng cụ và khay bán thành phẩm chưa phân loại...'
                      : 'Chưa có mô tả'
                  }
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 disabled:bg-slate-50 disabled:text-slate-600 disabled:cursor-not-allowed"
                />
              </div>
            </div>

            {/* After 5S */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900">Ảnh Sau 5S</span>
                {canEditCurrentArea && (
                  <>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => afterInputRef.current?.click()}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-900"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        Tải ảnh lên
                      </button>
                      {afterImage && (
                        <button
                          type="button"
                          onClick={() => {
                            setAfterImage('');
                            setSavedNotice(false);
                          }}
                          aria-label="Xóa ảnh Sau 5S"
                          className="text-xs text-slate-400 hover:text-red-700"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <input
                      ref={afterInputRef}
                      type="file"
                      accept="image/*"
                      aria-label="Chọn tệp ảnh Sau 5S"
                      onChange={(e) => handleFileUpload(e.target.files?.[0], 'after')}
                      className="hidden"
                    />
                  </>
                )}
              </div>

              <div className="aspect-[16/9] rounded-lg border border-dashed border-slate-300 bg-slate-50 overflow-hidden flex items-center justify-center">
                {afterImage ? (
                  <img
                    src={afterImage}
                    alt={`Ảnh Sau 5S của ${selectedArea.name}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : canEditCurrentArea ? (
                  <button
                    type="button"
                    onClick={() => afterInputRef.current?.click()}
                    className="text-center p-6 text-slate-500 hover:text-teal-800"
                  >
                    <Upload className="w-6 h-6 mx-auto mb-2 text-slate-400" />
                    <span className="block text-xs font-medium">
                      Nhấn để tải ảnh kết quả Sau 5S
                    </span>
                    <span className="block text-[11px] text-slate-400 mt-1">
                      Chụp rõ góc tương đồng để dễ đối chiếu cải tiến
                    </span>
                  </button>
                ) : (
                  <span className="text-xs text-slate-400">Chưa có ảnh Sau 5S</span>
                )}
              </div>

              <div>
                <label htmlFor="ev-after-caption" className="block text-xs font-medium text-slate-600 mb-1">
                  Mô tả kết quả Sau 5S
                </label>
                <input
                  id="ev-after-caption"
                  type="text"
                  disabled={!canEditCurrentArea}
                  value={afterCaption}
                  onChange={(e) => {
                    setAfterCaption(e.target.value);
                    setSavedNotice(false);
                  }}
                  placeholder={
                    canEditCurrentArea
                      ? 'Ví dụ: Đã sắp xếp gọn gàng đúng vạch định vị & dán nhãn...'
                      : 'Chưa có mô tả'
                  }
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 disabled:bg-slate-50 disabled:text-slate-600 disabled:cursor-not-allowed"
                />
              </div>
            </div>
          </div>

          {/* Confirmer & Notes */}
          <div className="pt-5 border-t border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="ev-confirmer" className="block text-xs font-semibold text-slate-700 mb-1">
                Trưởng Labo
              </label>
              <input
                id="ev-confirmer"
                type="text"
                disabled={!canEditCurrentArea}
                value={confirmer}
                onChange={(e) => {
                  setConfirmer(e.target.value);
                  setSavedNotice(false);
                }}
                placeholder={canEditCurrentArea ? 'Họ tên Trưởng Labo' : '—'}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 disabled:bg-slate-50 disabled:text-slate-600 disabled:cursor-not-allowed"
              />
            </div>

            <div>
              <label htmlFor="ev-date" className="block text-xs font-semibold text-slate-700 mb-1">
                Ngày chụp / xác nhận
              </label>
              <input
                id="ev-date"
                type="date"
                disabled={!canEditCurrentArea}
                value={capturedAt}
                onChange={(e) => {
                  setCapturedAt(e.target.value);
                  setSavedNotice(false);
                }}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 disabled:bg-slate-50 disabled:text-slate-600 disabled:cursor-not-allowed"
              />
            </div>

            <div>
              <label htmlFor="ev-notes" className="block text-xs font-semibold text-slate-700 mb-1">
                Ghi chú đánh giá
              </label>
              <input
                id="ev-notes"
                type="text"
                disabled={!canEditCurrentArea}
                value={notes}
                onChange={(e) => {
                  setNotes(e.target.value);
                  setSavedNotice(false);
                }}
                placeholder={canEditCurrentArea ? 'Nhận xét cải tiến hoặc kiến nghị...' : '—'}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 disabled:bg-slate-50 disabled:text-slate-600 disabled:cursor-not-allowed"
              />
            </div>
          </div>

          {uploadError && (
            <p role="alert" className="text-xs font-medium text-red-700">
              {uploadError}
            </p>
          )}

          {canEditCurrentArea && (
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="submit"
                className="px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap"
              >
                Lưu minh chứng &amp; đồng bộ BHVS 002/1
              </button>
            </div>
          )}
        </div>
      </form>
    </div>
  );
}
