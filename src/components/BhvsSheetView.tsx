import { useMemo } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Lock,
  XCircle,
} from 'lucide-react';
import type { FiveSState, PersonnelMeta } from '../types/fiveS';
import {
  EVIDENCE_CATEGORIES,
  countEvidencePhotos,
  hasAnyEvidenceDisplayableContent,
  hasCategoryContent,
  normalizeEvidenceCategories,
} from '../utils/evidenceLogic';
import {
  FREQUENCY_LABELS,
  STATUS_LABELS,
  computeAreaCompliance,
  computeItemCompliance,
  createStorageKey,
  formatMonthLabel,
  getDaysInMonth,
  getWeekdayShort,
  isDayApplicable,
  parseMonthKey,
} from '../utils/fiveSLogic';

interface BhvsSheetViewProps {
  state: FiveSState;
  monthKey: string;
  selectedAreaId: string;
  canManageCatalog: boolean;
  canEditPersonnel: boolean;
  canEvaluateEvidence: boolean;
  canOperateArea: (areaId: string) => boolean;
  isScopedAuditor: boolean;
  onChangeMonth: (monthKey: string) => void;
  onSelectArea: (areaId: string) => void;
  onToggleCheck: (areaId: string, itemId: string, day: number) => void;
  onUpdatePersonnel: (areaId: string, personnel: PersonnelMeta) => void;
  onGoToEvidence: () => void;
  onGoToData: () => void;
}

export function BhvsSheetView({
  state,
  monthKey,
  selectedAreaId,
  canManageCatalog,
  canEditPersonnel,
  canEvaluateEvidence,
  canOperateArea,
  isScopedAuditor,
  onChangeMonth,
  onSelectArea,
  onToggleCheck,
  onUpdatePersonnel,
  onGoToEvidence,
  onGoToData,
}: BhvsSheetViewProps) {
  const { year, month } = parseMonthKey(monthKey);
  const daysInMonth = getDaysInMonth(year, month);
  const daysArray = useMemo(
    () => Array.from({ length: daysInMonth }, (_, i) => i + 1),
    [daysInMonth],
  );

  const selectedArea =
    state.areas.find((a) => a.id === selectedAreaId) ?? state.areas[0] ?? null;

  const storageKey = selectedArea ? createStorageKey(monthKey, selectedArea.id) : '';
  const areaItems = useMemo(
    () => (selectedArea ? state.items.filter((i) => i.areaId === selectedArea.id) : []),
    [state.items, selectedArea],
  );
  const checksMap = storageKey ? state.checks[storageKey] : undefined;

  const areaCompliance = useMemo(
    () => computeAreaCompliance(areaItems, checksMap, year, month),
    [areaItems, checksMap, year, month],
  );

  const personnel: PersonnelMeta = useMemo(() => {
    const existing = storageKey ? state.personnel[storageKey] : undefined;
    return (
      existing ?? {
        teamLeader: selectedArea?.supervisor ?? '',
        inspector: '',
        approver: '',
      }
    );
  }, [storageKey, state.personnel, selectedArea]);

  const evidence = storageKey ? state.evidence[storageKey] : undefined;
  const lastUpdated = storageKey ? state.archiveMeta[storageKey]?.updatedAt : undefined;
  const canEditSelectedArea = selectedArea ? canOperateArea(selectedArea.id) : false;

  if (!selectedArea) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
        <p className="text-base font-semibold text-slate-900">Chưa có khu vực kiểm tra nào</p>
        <p className="text-sm text-slate-500 mt-1">
          {canManageCatalog
            ? 'Vui lòng thêm khu vực tại trang DATA để bắt đầu lập phiếu BHVS 002/1.'
            : 'Vui lòng liên hệ Quản trị viên để khởi tạo khu vực kiểm tra 5S.'}
        </p>
        {canManageCatalog && (
          <button
            type="button"
            onClick={onGoToData}
            className="mt-4 px-4 py-2 text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800"
          >
            Mở danh mục DATA
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6 print-full">
      {/* Official Form Header — mirrors BHVS 002/1 cells C4, C6, G2:L4, M2:AC4, V2:Y4 */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-50/70">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-mono font-semibold text-teal-800">BHVS 002/1</span>
              <span aria-hidden="true">·</span>
              <span>Phiếu theo dõi vệ sinh 5S</span>
            </div>
            <h1 className="mt-1 text-xl font-bold text-slate-900">
              <span className="font-mono">{selectedArea.code}</span> — {selectedArea.name}
            </h1>
          </div>

          <div className="no-print flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
              <Lock className="w-3.5 h-3.5 text-slate-400" />
              Cột <span className="font-mono">AE:AF</span> &amp; <span className="font-mono">M2:AC4</span> tự động tính
            </span>
          </div>
        </div>

        {/* Form Controls Grid: C4 & C6 | G2:L4 Personnel | M2:AC4 & V2:Y4 Auto Summary */}
        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          {/* Zone 1: C4 (Tháng/Năm) & C6 (Khu vực) */}
          <div className="lg:col-span-4 p-5 space-y-4">
            <div>
              <label
                htmlFor="bhvs-c4-month"
                className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1.5"
              >
                <span>Tháng / Năm kiểm tra</span>
                <span className="font-mono text-[11px] font-normal text-slate-400">Ô C4</span>
              </label>
              <input
                id="bhvs-c4-month"
                type="month"
                value={monthKey}
                onChange={(e) => e.target.value && onChangeMonth(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label
                htmlFor="bhvs-c6-area"
                className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1.5"
              >
                <span>Khu vực kiểm tra</span>
                <span className="font-mono text-[11px] font-normal text-slate-400">Ô C6</span>
              </label>
              <select
                id="bhvs-c6-area"
                value={selectedArea.id}
                onChange={(e) => onSelectArea(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                {state.areas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {a.name}
                    {isScopedAuditor
                      ? canOperateArea(a.id)
                        ? ' (Được phân công)'
                        : ' (Chỉ xem)'
                      : ''}
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-xs text-slate-500">
                Bộ phận: {selectedArea.department}
              </p>
            </div>
          </div>

          {/* Zone 2: G2:L4 Personnel Metadata (Editable by Admin & Supervisor; Read-only for auditor/viewer) */}
          <div className="lg:col-span-4 p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold text-slate-700">Thông tin nhân sự phụ trách</h2>
              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-400">
                {!canEditPersonnel && <Lock className="w-3 h-3 text-slate-400" />}
                {canEditPersonnel ? 'Vùng G2:L4' : 'Chỉ xem'}
              </span>
            </div>

            <div className="space-y-2.5">
              <div>
                <label htmlFor="bhvs-leader" className="block text-xs text-slate-500 mb-1">
                  Người thực hiện
                </label>
                <input
                  id="bhvs-leader"
                  type="text"
                  disabled={!canEditPersonnel}
                  value={personnel.teamLeader}
                  onChange={(e) =>
                    canEditPersonnel &&
                    onUpdatePersonnel(selectedArea.id, { ...personnel, teamLeader: e.target.value })
                  }
                  placeholder={canEditPersonnel ? 'Nhập họ tên người thực hiện...' : '—'}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600 disabled:bg-slate-50 disabled:text-slate-600 disabled:cursor-not-allowed"
                />
              </div>

              <div>
                <label htmlFor="bhvs-inspector" className="block text-xs text-slate-500 mb-1">
                  Trưởng Labo
                </label>
                <input
                  id="bhvs-inspector"
                  type="text"
                  disabled={!canEditPersonnel}
                  value={personnel.inspector}
                  onChange={(e) =>
                    canEditPersonnel &&
                    onUpdatePersonnel(selectedArea.id, { ...personnel, inspector: e.target.value })
                  }
                  placeholder={canEditPersonnel ? 'Nhập họ tên Trưởng Labo...' : '—'}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600 disabled:bg-slate-50 disabled:text-slate-600 disabled:cursor-not-allowed"
                />
              </div>

              <div>
                <label htmlFor="bhvs-approver" className="block text-xs text-slate-500 mb-1">
                  Người phê duyệt
                </label>
                <input
                  id="bhvs-approver"
                  type="text"
                  disabled={!canEditPersonnel}
                  value={personnel.approver}
                  onChange={(e) =>
                    canEditPersonnel &&
                    onUpdatePersonnel(selectedArea.id, { ...personnel, approver: e.target.value })
                  }
                  placeholder={canEditPersonnel ? 'Nhập họ tên người duyệt...' : '—'}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600 disabled:bg-slate-50 disabled:text-slate-600 disabled:cursor-not-allowed"
                />
              </div>
            </div>
          </div>

          {/* Zone 3: M2:AC4 & V2:Y4 Protected Auto-Calculated Compliance Summary */}
          <div className="lg:col-span-4 p-5 bg-slate-50/50 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-slate-700">Tổng hợp tuân thủ tự động</h2>
                <span className="font-mono text-[11px] text-slate-400">Vùng M2:AC4 · V2:Y4</span>
              </div>

              <div className="mt-3 flex items-baseline justify-between gap-3">
                <div>
                  <span
                    data-testid="bhvs-area-rate"
                    className="font-mono text-3xl font-bold text-slate-900 tabular-nums"
                  >
                    {areaCompliance.rate.toFixed(1)}%
                  </span>
                  <span className="ml-2 text-xs text-slate-500 font-mono tabular-nums">
                    ({areaCompliance.completed}/{areaCompliance.totalApplicable} lượt)
                  </span>
                </div>
                <span
                  className={`inline-flex items-center gap-1 text-xs font-semibold whitespace-nowrap ${
                    areaCompliance.status === 'pass'
                      ? 'text-emerald-700'
                      : areaCompliance.status === 'warning'
                        ? 'text-amber-700'
                        : areaCompliance.status === 'fail'
                          ? 'text-red-700'
                          : 'text-slate-500'
                  }`}
                >
                  {areaCompliance.status === 'pass' && <CheckCircle2 className="w-4 h-4" />}
                  {areaCompliance.status === 'warning' && <AlertTriangle className="w-4 h-4" />}
                  {areaCompliance.status === 'fail' && <XCircle className="w-4 h-4" />}
                  {STATUS_LABELS[areaCompliance.status]}
                </span>
              </div>

              <div className="mt-3 h-2 w-full bg-slate-200 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-200 ${
                    areaCompliance.status === 'pass'
                      ? 'bg-emerald-600'
                      : areaCompliance.status === 'warning'
                        ? 'bg-amber-600'
                        : 'bg-red-600'
                  }`}
                  style={{ width: `${Math.min(100, areaCompliance.rate)}%` }}
                />
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-200 grid grid-cols-3 gap-2 text-xs">
              <div>
                <span className="text-slate-500 block">Hàng ngày</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {areaCompliance.byFrequency.daily.rate.toFixed(0)}%
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Hàng tuần (T6)</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {areaCompliance.byFrequency.weekly.rate.toFixed(0)}%
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Hàng tháng</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {areaCompliance.byFrequency.monthly.rate.toFixed(0)}%
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Matrix Grid D9:AD46 + AE:AF */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-600">
            <span className="font-semibold text-slate-900">Vùng chấm điểm D9:AD46</span>
            <span className="mx-2 text-slate-300" aria-hidden="true">|</span>
            <span>
              Quy ước: <strong className="text-teal-800">☑</strong> Hoàn thành ·{' '}
              <strong className="text-slate-500">—</strong> Không áp dụng (CN nghỉ, Hàng tuần vào T6, Hàng tháng vào ngày cuối tháng)
            </span>
          </div>
          {lastUpdated && (
            <span className="text-xs text-slate-400 font-mono tabular-nums">
              Đồng bộ LƯU TRỮ 5S: {new Date(lastUpdated).toLocaleString('vi-VN')}
            </span>
          )}
        </div>

        {!canEditSelectedArea && (
          <div className="no-print px-6 py-2.5 bg-amber-50/80 border-b border-amber-200 flex items-center gap-2 text-xs text-amber-900">
            <Lock className="w-3.5 h-3.5 shrink-0 text-amber-700" />
            <span>
              {isScopedAuditor
                ? `Khu vực ${selectedArea.code} ngoài phạm vi được phân công của bạn — chỉ xem, không thể đánh dấu chấm điểm.`
                : 'Chế độ chỉ xem — các ô chấm điểm trên phiếu BHVS 002/1 đã được khóa.'}
            </span>
          </div>
        )}

        {areaItems.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-slate-700">
              Khu vực này chưa có hạng mục vệ sinh 5S nào trong DATA.
            </p>
            {canManageCatalog && (
              <button
                type="button"
                onClick={onGoToData}
                className="mt-3 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800"
              >
                Thêm hạng mục tại DATA
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="no-print lg:hidden px-4 py-2 bg-slate-50 border-b border-slate-200 text-[11px] font-medium text-teal-800">
              Vuốt ngang bảng sang phải để chấm từng ngày (1–31) và xem tỷ lệ AE:AF →
            </div>
            <div className="overflow-x-auto matrix-scroll">
              <table className="w-full border-separate border-spacing-0 text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-600">
                    <th className="md:sticky md:left-0 md:z-20 bg-slate-50 py-2.5 px-1.5 text-center font-semibold border-b border-r border-slate-200 w-[42px] min-w-[42px] max-w-[42px] box-border">
                      STT
                    </th>
                    <th className="md:sticky md:left-[42px] md:z-20 md:shadow-[4px_0_8px_-4px_rgba(15,23,42,0.12)] bg-slate-50 py-2.5 px-3 text-left font-semibold border-b border-r border-slate-200 min-w-[180px] sm:min-w-[210px] max-w-[240px] box-border">
                      Vị trí / Thiết bị &amp; Người thực hiện
                    </th>
                    <th className="py-2.5 px-2.5 text-left font-semibold border-b border-r border-slate-200 whitespace-nowrap bg-slate-50">
                      Định kỳ
                    </th>
                    {daysArray.map((day) => {
                      const wd = getWeekdayShort(year, month, day);
                      const isSunday = wd === 'CN';
                      const isFriday = wd === 'T6';
                      const isLastDay = day === daysInMonth;
                      return (
                        <th
                          key={day}
                          className={`py-2 px-1 text-center border-b border-r border-slate-200 w-[36px] min-w-[36px] box-border ${
                            isSunday
                              ? 'bg-slate-100/90 text-slate-400'
                              : isFriday || isLastDay
                                ? 'bg-teal-50/80 text-teal-900'
                                : 'bg-slate-50 text-slate-700'
                          }`}
                        >
                          <div className="font-mono font-semibold leading-tight tabular-nums">{day}</div>
                          <div className="text-[10px] font-normal leading-tight mt-0.5">{wd}</div>
                        </th>
                      );
                    })}
                    <th className="lg:sticky lg:right-[116px] lg:z-20 lg:shadow-[-4px_0_8px_-4px_rgba(15,23,42,0.12)] py-2.5 px-2.5 text-right font-semibold bg-slate-100 border-b border-slate-200 border-l-2 border-l-slate-300 border-r border-r-slate-200 whitespace-nowrap w-[88px] min-w-[88px] max-w-[88px] box-border">
                      Tỷ lệ (AE)
                    </th>
                    <th className="lg:sticky lg:right-0 lg:z-20 py-2.5 px-2.5 text-left font-semibold bg-slate-100 border-b border-slate-200 whitespace-nowrap w-[116px] min-w-[116px] max-w-[116px] box-border">
                      Trạng thái
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {areaItems.map((item, idx) => {
                    const itemCompliance = computeItemCompliance(item, checksMap, year, month);
                    return (
                      <tr key={item.id} className="group hover:bg-slate-50/80">
                        <td className="md:sticky md:left-0 md:z-10 bg-white group-hover:bg-slate-50 py-2 px-1.5 text-center font-mono text-slate-500 border-b border-r border-slate-200 tabular-nums w-[42px] min-w-[42px] max-w-[42px] box-border">
                          {idx + 1}
                        </td>
                        <td className="md:sticky md:left-[42px] md:z-10 md:shadow-[4px_0_8px_-4px_rgba(15,23,42,0.12)] bg-white group-hover:bg-slate-50 py-2 px-3 border-b border-r border-slate-200 min-w-[180px] sm:min-w-[210px] max-w-[240px] box-border">
                          <div className="font-medium text-slate-900 leading-snug">{item.equipment}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">{item.assignee}</div>
                        </td>
                        <td className="py-2 px-2.5 border-b border-r border-slate-200 whitespace-nowrap text-slate-700 font-medium">
                          {FREQUENCY_LABELS[item.frequency]}
                        </td>
                        {daysArray.map((day) => {
                          const applicable = isDayApplicable(item.frequency, year, month, day);
                          const checked = checksMap?.[item.id]?.[String(day)] === true;
                          const wd = getWeekdayShort(year, month, day);

                          if (!applicable) {
                            return (
                              <td
                                key={day}
                                className={`p-1 text-center border-b border-r border-slate-200/80 select-none w-[36px] min-w-[36px] box-border ${
                                  wd === 'CN' ? 'bg-slate-100/75' : 'bg-slate-50/50'
                                }`}
                              >
                                <span className="text-slate-300 font-mono" aria-label="Không áp dụng">
                                  —
                                </span>
                              </td>
                            );
                          }

                          return (
                            <td
                              key={day}
                              className="p-1 text-center border-b border-r border-slate-200/80 w-[36px] min-w-[36px] box-border"
                            >
                              <button
                                type="button"
                                role="checkbox"
                                disabled={!canEditSelectedArea}
                                aria-checked={checked}
                                aria-label={`${item.equipment} — Ngày ${day}/${month} (${wd})`}
                                title={
                                  canEditSelectedArea
                                    ? undefined
                                    : 'Chỉ xem — khu vực ngoài phạm vi được phân công'
                                }
                                onClick={() =>
                                  canEditSelectedArea && onToggleCheck(selectedArea.id, item.id, day)
                                }
                                className={`w-6 h-6 mx-auto rounded-[5px] border-2 flex items-center justify-center transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-1 ${
                                  checked
                                    ? canEditSelectedArea
                                      ? 'bg-teal-700 border-teal-800 text-white shadow-xs hover:bg-teal-800 hover:border-teal-900 active:scale-95'
                                      : 'bg-teal-700/60 border-teal-700/60 text-white cursor-not-allowed'
                                    : canEditSelectedArea
                                      ? 'bg-white border-slate-600 text-transparent shadow-xs hover:border-teal-700 hover:bg-teal-50 hover:scale-105 active:scale-95'
                                      : 'bg-slate-100 border-slate-300 text-transparent cursor-not-allowed'
                                }`}
                              >
                                <Check className="w-3.5 h-3.5 stroke-[3.25]" />
                              </button>
                            </td>
                          );
                        })}
                        <td className="lg:sticky lg:right-[116px] lg:z-10 lg:shadow-[-4px_0_8px_-4px_rgba(15,23,42,0.12)] py-2 px-2.5 text-right font-mono font-semibold text-slate-900 bg-slate-50 border-b border-slate-200 border-l-2 border-l-slate-300 border-r border-r-slate-200 tabular-nums whitespace-nowrap w-[88px] min-w-[88px] max-w-[88px] box-border">
                          {itemCompliance.rate.toFixed(1)}%
                          <span className="block text-[10px] font-normal text-slate-400">
                            {itemCompliance.completed}/{itemCompliance.totalApplicable}
                          </span>
                        </td>
                        <td className="lg:sticky lg:right-0 lg:z-10 py-2 px-2.5 bg-slate-50 border-b border-slate-200 whitespace-nowrap w-[116px] min-w-[116px] max-w-[116px] box-border">
                          <span
                            className={`font-semibold ${
                              itemCompliance.status === 'pass'
                                ? 'text-emerald-700'
                                : itemCompliance.status === 'warning'
                                  ? 'text-amber-700'
                                  : itemCompliance.status === 'fail'
                                    ? 'text-red-700'
                                    : 'text-slate-500'
                            }`}
                          >
                            {STATUS_LABELS[itemCompliance.status]}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* Auto-Synced Evidence Footer — mirrors BHVS 002/1!B48:AF54 */}
      <section aria-labelledby="bhvs-evidence-heading" className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/60">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-mono font-semibold text-slate-700">B48:AF54</span>
              <span aria-hidden="true">·</span>
              <span>Đồng bộ tự động từ MINH CHỨNG 5S (3 thể loại Trước / Sau 5S)</span>
            </div>
            <h2 id="bhvs-evidence-heading" className="text-base font-bold text-slate-900 mt-0.5">
              Ảnh minh chứng Trước / Sau 5S — {formatMonthLabel(monthKey)}
            </h2>
          </div>

          <button
            type="button"
            onClick={onGoToEvidence}
            className="no-print inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 whitespace-nowrap"
          >
            <Camera className="w-4 h-4" />
            {canEditSelectedArea
              ? 'Cập nhật ảnh tại MINH CHỨNG 5S'
              : 'Xem ảnh tại MINH CHỨNG 5S'}
          </button>
        </div>

        {evidence && hasAnyEvidenceDisplayableContent(evidence, canEvaluateEvidence) ? (
          (() => {
            const normalizedCats = normalizeEvidenceCategories(evidence);
            const evCounts = countEvidencePhotos(evidence);
            const categoriesToDisplay = EVIDENCE_CATEGORIES.filter((cat) =>
              hasCategoryContent(normalizedCats[cat.id]),
            );

            return (
              <div className="p-6 space-y-6">
                {categoriesToDisplay.length > 0 ? (
                  <div className="space-y-6">
                    {categoriesToDisplay.map((cat) => {
                      const catPhotos = normalizedCats[cat.id];
                      const catStat = evCounts.perCategory[cat.id];
                      return (
                        <div
                          key={cat.id}
                          data-testid={`bhvs-evidence-cat-${cat.id}`}
                          className="border border-slate-200 rounded-xl p-4 bg-slate-50/40 space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-xs font-bold text-slate-900">{cat.label}</h3>
                            <span className="text-[11px] font-mono text-slate-500">
                              {catStat.count}/2 ảnh
                            </span>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                            <div>
                              <div className="text-xs font-semibold text-slate-700 mb-1.5">
                                Ảnh Trước 5S
                              </div>
                              <div className="w-full aspect-[16/9] min-h-[168px] rounded-lg border border-slate-200 bg-slate-100/70 overflow-hidden flex items-center justify-center">
                                {catPhotos.beforeImage ? (
                                  <img
                                    src={catPhotos.beforeImage}
                                    alt={`Ảnh Trước 5S (${cat.shortLabel}) tại ${selectedArea.name}`}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-contain"
                                  />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
                                    Chưa tải ảnh Trước 5S
                                  </div>
                                )}
                              </div>
                              {catPhotos.beforeCaption && (
                                <p className="mt-1.5 text-xs text-slate-600">
                                  {catPhotos.beforeCaption}
                                </p>
                              )}
                            </div>

                            <div>
                              <div className="text-xs font-semibold text-teal-800 mb-1.5">
                                Ảnh Sau 5S
                              </div>
                              <div className="w-full aspect-[16/9] min-h-[168px] rounded-lg border border-slate-200 bg-slate-100/70 overflow-hidden flex items-center justify-center">
                                {catPhotos.afterImage ? (
                                  <img
                                    src={catPhotos.afterImage}
                                    alt={`Ảnh Sau 5S (${cat.shortLabel}) tại ${selectedArea.name}`}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-contain"
                                  />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
                                    Chưa tải ảnh Sau 5S
                                  </div>
                                )}
                              </div>
                              {catPhotos.afterCaption && (
                                <p className="mt-1.5 text-xs text-slate-600">
                                  {catPhotos.afterCaption}
                                </p>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    Chưa có ảnh Trước / Sau 5S được tải lên cho khu vực này.
                  </p>
                )}

                <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span>
                      Ngày ghi nhận:{' '}
                      <strong className="font-mono text-slate-900">
                        {evidence.capturedAt || '—'}
                      </strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Độ phủ ảnh:{' '}
                      <strong className="font-mono text-slate-900">
                        {evCounts.uploadedSlots}/{evCounts.totalSlots} ảnh
                      </strong>
                    </span>
                    {canEvaluateEvidence && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>
                          Xác nhận Trưởng Labo:{' '}
                          <strong className="text-slate-900" data-testid="bhvs-evidence-confirmer">
                            {evidence.confirmer || 'Chưa cập nhật'}
                          </strong>
                        </span>
                      </>
                    )}
                  </div>
                  {canEvaluateEvidence && evidence.notes && (
                    <span className="text-slate-700" data-testid="bhvs-evidence-notes">
                      Ghi chú đánh giá: {evidence.notes}
                    </span>
                  )}
                </div>
              </div>
            );
          })()
        ) : (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-700">
              Chưa có ảnh minh chứng Trước / Sau 5S cho khu vực này trong {formatMonthLabel(monthKey)}.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Tải ảnh theo 3 thể loại (Tổng quan khu vực, Thiết bị/dụng cụ, Cơ sở hạ tầng) tại
              trang MINH CHỨNG 5S để tự động đồng bộ hiển thị tại đây.
            </p>
            {canEditSelectedArea && (
              <button
                type="button"
                onClick={onGoToEvidence}
                className="no-print mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800"
              >
                <Camera className="w-4 h-4" />
                Tải ảnh minh chứng 5S
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
