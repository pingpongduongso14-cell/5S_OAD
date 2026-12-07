import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import type { ComplianceStatus, FiveSState, Frequency } from '../types/fiveS';
import { FREQUENCY_LABELS, STATUS_LABELS } from '../utils/fiveSLogic';
import { computeDashboardVisualStats } from '../utils/dashboardStats';

interface FiveSVisualStatsProps {
  state: FiveSState;
  monthKey: string;
  areaFilter: 'all' | string;
  selectedDay: number;
  onChangeAreaFilter: (areaId: 'all' | string) => void;
  onSelectArea: (areaId: string) => void;
  onChangeDay: (day: number) => void;
  onOpenBhvs: (areaId: string) => void;
}

const STATUS_META: Record<
  ComplianceStatus,
  { label: string; stroke: string; barBg: string; textClass: string; swatchClass: string }
> = {
  pass: {
    label: 'Đạt chuẩn (≥ 90%)',
    stroke: '#059669',
    barBg: 'bg-emerald-600',
    textClass: 'text-emerald-700',
    swatchClass: 'bg-emerald-600',
  },
  warning: {
    label: 'Cần cải thiện (70–89%)',
    stroke: '#D97706',
    barBg: 'bg-amber-500',
    textClass: 'text-amber-700',
    swatchClass: 'bg-amber-500',
  },
  fail: {
    label: 'Chưa đạt (< 70%)',
    stroke: '#DC2626',
    barBg: 'bg-red-600',
    textClass: 'text-red-700',
    swatchClass: 'bg-red-600',
  },
  pending: {
    label: 'Chưa phát sinh',
    stroke: '#CBD5E1',
    barBg: 'bg-slate-300',
    textClass: 'text-slate-500',
    swatchClass: 'bg-slate-300',
  },
};

function CompactStatusLabel({ status }: { status: ComplianceStatus }) {
  if (status === 'pass') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        {STATUS_LABELS[status]}
      </span>
    );
  }
  if (status === 'warning') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 whitespace-nowrap">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        {STATUS_LABELS[status]}
      </span>
    );
  }
  if (status === 'fail') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 whitespace-nowrap">
        <XCircle className="w-3.5 h-3.5 shrink-0" />
        {STATUS_LABELS[status]}
      </span>
    );
  }
  return <span className="text-xs font-medium text-slate-500 whitespace-nowrap">{STATUS_LABELS[status]}</span>;
}

export function FiveSVisualStats({
  state,
  monthKey,
  areaFilter,
  selectedDay,
  onChangeAreaFilter,
  onSelectArea,
  onChangeDay,
  onOpenBhvs,
}: FiveSVisualStatsProps) {
  const [frequencyFilter, setFrequencyFilter] = useState<'all' | Frequency>('all');
  const [areaSortMode, setAreaSortMode] = useState<'code' | 'rate'>('code');
  const [showAllAttention, setShowAllAttention] = useState(false);

  const stats = useMemo(
    () =>
      computeDashboardVisualStats(state, monthKey, {
        areaFilter,
        frequencyFilter,
      }),
    [state, monthKey, areaFilter, frequencyFilter],
  );

  const clampedDay = Math.min(Math.max(1, selectedDay), stats.daysInMonth);
  const inspectedDayPoint =
    stats.dailySeries[clampedDay - 1] ?? stats.dailySeries[0] ?? null;

  const selectedAreaObj = useMemo(
    () => (areaFilter === 'all' ? null : state.areas.find((a) => a.id === areaFilter) ?? null),
    [areaFilter, state.areas],
  );

  const sortedAreaBars = useMemo(() => {
    if (areaSortMode === 'code') return stats.areaComparison;
    return [...stats.areaComparison].sort((a, b) => {
      if (a.rate !== b.rate) return b.rate - a.rate;
      return a.area.code.localeCompare(b.area.code, 'vi', { numeric: true });
    });
  }, [stats.areaComparison, areaSortMode]);

  // SVG Donut geometry
  const donutSize = 164;
  const strokeWidth = 18;
  const radius = (donutSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const donutSegments = useMemo(() => {
    const total = stats.scopeItemCount;
    if (total <= 0) return [];
    let cumulativeFraction = 0;
    return stats.statusDistribution
      .filter((b) => b.count > 0)
      .map((bucket) => {
        const fraction = bucket.count / total;
        const dashLength = fraction * circumference;
        const dashOffset = -cumulativeFraction * circumference;
        cumulativeFraction += fraction;
        return {
          ...bucket,
          dashLength,
          dashOffset,
          stroke: STATUS_META[bucket.status].stroke,
        };
      });
  }, [stats.scopeItemCount, stats.statusDistribution, circumference]);

  const visibleAttentionItems = showAllAttention
    ? stats.attentionItems
    : stats.attentionItems.slice(0, 6);

  const hasActiveFilter = areaFilter !== 'all' || frequencyFilter !== 'all';

  return (
    <section
      aria-labelledby="visual-stats-heading"
      data-testid="fives-visual-stats"
      className="bg-white border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-200"
    >
      {/* Header & Interactive Scope Controls */}
      <div className="p-6">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 id="visual-stats-heading" className="text-base font-bold text-slate-900">
              Thống kê trực quan trạng thái thực hiện 5S
            </h2>
            <p className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>
                {selectedAreaObj
                  ? `${selectedAreaObj.code} — ${selectedAreaObj.name}`
                  : `Toàn hệ thống (${stats.scopeAreaCount} khu vực)`}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{stats.scopeItemCount} hạng mục</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {stats.totalCompleted}/{stats.totalApplicable} lượt đã thực hiện
              </span>
              {hasActiveFilter && (
                <>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => {
                      onChangeAreaFilter('all');
                      setFrequencyFilter('all');
                    }}
                    className="inline-flex items-center gap-1 font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Đặt lại bộ lọc
                  </button>
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 shrink-0">
            {/* Frequency segmented control */}
            <div
              role="group"
              aria-label="Lọc thống kê theo định kỳ"
              className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0"
            >
              {(
                [
                  { id: 'all', label: 'Tất cả' },
                  { id: 'daily', label: 'Hàng ngày' },
                  { id: 'weekly', label: 'Hàng tuần' },
                  { id: 'monthly', label: 'Hàng tháng' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={frequencyFilter === tab.id}
                  onClick={() => setFrequencyFilter(tab.id)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    frequencyFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Area scope selector */}
            <select
              aria-label="Lọc thống kê theo khu vực"
              value={areaFilter}
              onChange={(e) => {
                const next = e.target.value;
                onChangeAreaFilter(next);
                if (next !== 'all') onSelectArea(next);
              }}
              className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-800 max-w-[230px] focus:outline-none focus:ring-2 focus:ring-teal-600"
            >
              <option value="all">Tất cả khu vực ({state.areas.length})</option>
              {state.areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} — {a.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Empty State when no items match */}
      {stats.scopeItemCount === 0 ? (
        <div className="p-12 text-center">
          <p className="text-sm font-medium text-slate-700">
            Không có hạng mục 5S nào trong phạm vi lọc hiện tại.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Thử chuyển sang bộ lọc định kỳ &quot;Tất cả&quot; hoặc xem toàn bộ khu vực để hiển thị biểu đồ thống kê.
          </p>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={() => {
                onChangeAreaFilter('all');
                setFrequencyFilter('all');
              }}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Xem toàn hệ thống
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Row 1: Status Donut (Left 5 cols) + Area/Item Comparison & Frequency Progress (Right 7 cols) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
            {/* Left Panel: Item Status Distribution Donut */}
            <div className="lg:col-span-5 p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900">
                    Phân bố trạng thái hạng mục 5S
                  </h3>
                  <CompactStatusLabel status={stats.overallStatus} />
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tỷ trọng hạng mục theo ngưỡng đánh giá chuẩn BHVS 002/1
                </p>

                <div className="mt-6 flex flex-col sm:flex-row items-center gap-6">
                  {/* Donut SVG */}
                  <div className="relative shrink-0" style={{ width: donutSize, height: donutSize }}>
                    <svg
                      width={donutSize}
                      height={donutSize}
                      viewBox={`0 0 ${donutSize} ${donutSize}`}
                      role="img"
                      aria-label={`Biểu đồ tròn phân bố trạng thái 5S, tỷ lệ hoàn thành ${stats.overallRate.toFixed(1)}%`}
                      className="-rotate-90"
                    >
                      <circle
                        cx={donutSize / 2}
                        cy={donutSize / 2}
                        r={radius}
                        fill="none"
                        stroke="#F1F5F9"
                        strokeWidth={strokeWidth}
                      />
                      {donutSegments.map((seg) => (
                        <circle
                          key={seg.status}
                          cx={donutSize / 2}
                          cy={donutSize / 2}
                          r={radius}
                          fill="none"
                          stroke={seg.stroke}
                          strokeWidth={strokeWidth}
                          strokeDasharray={`${seg.dashLength} ${circumference}`}
                          strokeDashoffset={seg.dashOffset}
                          strokeLinecap="butt"
                        />
                      ))}
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                      <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums leading-none">
                        {stats.overallRate.toFixed(1)}%
                      </span>
                      <span className="mt-1 text-[11px] font-medium text-slate-500">
                        Tỷ lệ đạt
                      </span>
                    </div>
                  </div>

                  {/* Distribution Legend Table */}
                  <div className="flex-1 w-full space-y-2.5">
                    {stats.statusDistribution.map((bucket) => {
                      const meta = STATUS_META[bucket.status];
                      return (
                        <div
                          key={bucket.status}
                          className="flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              aria-hidden="true"
                              className={`w-2.5 h-2.5 rounded-xs shrink-0 ${meta.swatchClass}`}
                            />
                            <span className="text-slate-700 font-medium truncate">
                              {meta.label}
                            </span>
                          </div>
                          <div className="flex items-center gap-2.5 shrink-0 font-mono tabular-nums">
                            <span className="font-semibold text-slate-900">
                              {bucket.count}
                            </span>
                            <span className="text-slate-400 w-12 text-right">
                              {bucket.share.toFixed(1)}%
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Unboxed Execution Summary Footer */}
              <div className="mt-6 pt-4 border-t border-slate-100 grid grid-cols-3 gap-3 text-xs">
                <div>
                  <p className="text-slate-500">Đã thực hiện</p>
                  <p className="mt-0.5 font-mono text-sm font-bold text-slate-900 tabular-nums">
                    {stats.totalCompleted}
                    <span className="text-xs font-normal text-slate-400">
                      /{stats.totalApplicable}
                    </span>
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Lượt còn thiếu</p>
                  <p
                    className={`mt-0.5 font-mono text-sm font-bold tabular-nums ${
                      stats.totalMissing > 0 ? 'text-amber-700' : 'text-emerald-700'
                    }`}
                  >
                    {stats.totalMissing}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Ảnh minh chứng</p>
                  <p className="mt-0.5 font-mono text-sm font-bold text-slate-900 tabular-nums">
                    {stats.evidenceAreasCount}
                    <span className="text-xs font-normal text-slate-400">
                      /{stats.scopeAreaCount} KV
                    </span>
                  </p>
                </div>
              </div>
            </div>

            {/* Right Panel: Area Comparison (or Single-Area Items) + Frequency Strip */}
            <div className="lg:col-span-7 p-6 flex flex-col justify-between">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      {selectedAreaObj
                        ? `Tiến độ hạng mục — ${selectedAreaObj.code} (${selectedAreaObj.name})`
                        : 'So sánh tỷ lệ thực hiện theo khu vực'}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {selectedAreaObj
                        ? 'Sắp xếp từ thấp đến cao để nhận diện nhanh hạng mục chưa đạt chuẩn 90%'
                        : 'Đường nét đứt thể hiện mốc chuẩn 90% · Nhấp một khu vực để xem chi tiết'}
                    </p>
                  </div>

                  {!selectedAreaObj && stats.areaComparison.length > 1 && (
                    <div
                      role="group"
                      aria-label="Sắp xếp khu vực"
                      className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-md text-[11px]"
                    >
                      <button
                        type="button"
                        aria-pressed={areaSortMode === 'code'}
                        onClick={() => setAreaSortMode('code')}
                        className={`px-2 py-1 rounded font-medium transition-colors whitespace-nowrap ${
                          areaSortMode === 'code'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Mã KV
                      </button>
                      <button
                        type="button"
                        aria-pressed={areaSortMode === 'rate'}
                        onClick={() => setAreaSortMode('rate')}
                        className={`px-2 py-1 rounded font-medium transition-colors whitespace-nowrap ${
                          areaSortMode === 'rate'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Tỷ lệ đạt
                      </button>
                    </div>
                  )}
                </div>

                {/* Horizontal Comparison Bars */}
                <div className="mt-5 space-y-3 max-h-[264px] overflow-y-auto pr-1">
                  {selectedAreaObj
                    ? stats.itemBreakdown.map((entry) => {
                        const meta = STATUS_META[entry.status];
                        return (
                          <div key={entry.item.id} className="space-y-1">
                            <div className="flex items-baseline justify-between gap-3 text-xs">
                              <div className="min-w-0 truncate">
                                <span className="font-medium text-slate-900">
                                  {entry.item.equipment}
                                </span>
                                <span className="text-slate-400 ml-2">
                                  {FREQUENCY_LABELS[entry.item.frequency]} · {entry.item.assignee}
                                </span>
                              </div>
                              <div className="shrink-0 font-mono tabular-nums text-right">
                                <span className={`font-semibold ${meta.textClass}`}>
                                  {entry.rate.toFixed(1)}%
                                </span>
                                <span className="text-slate-400 ml-1.5">
                                  ({entry.completed}/{entry.totalApplicable})
                                </span>
                              </div>
                            </div>
                            <div className="relative h-2.5 bg-slate-100 rounded-sm overflow-hidden">
                              <div
                                className={`h-full transition-all duration-200 ${meta.barBg}`}
                                style={{ width: `${Math.min(100, entry.rate)}%` }}
                              />
                              <div
                                aria-hidden="true"
                                title="Mốc đạt chuẩn 90%"
                                className="absolute top-0 bottom-0 left-[90%] w-px border-l border-dashed border-slate-500/70"
                              />
                            </div>
                          </div>
                        );
                      })
                    : sortedAreaBars.map((entry) => {
                        const meta = STATUS_META[entry.status];
                        return (
                          <button
                            key={entry.area.id}
                            type="button"
                            onClick={() => {
                              onChangeAreaFilter(entry.area.id);
                              onSelectArea(entry.area.id);
                            }}
                            className="w-full text-left group space-y-1 rounded-md px-1.5 py-1 -mx-1.5 hover:bg-slate-50 transition-colors"
                          >
                            <div className="flex items-baseline justify-between gap-3 text-xs">
                              <div className="min-w-0 truncate flex items-center gap-2">
                                <span className="font-mono font-semibold text-teal-800 shrink-0">
                                  {entry.area.code}
                                </span>
                                <span className="font-medium text-slate-900 group-hover:text-teal-900 truncate">
                                  {entry.area.name}
                                </span>
                              </div>
                              <div className="shrink-0 font-mono tabular-nums text-right">
                                <span className={`font-semibold ${meta.textClass}`}>
                                  {entry.rate.toFixed(1)}%
                                </span>
                                <span className="text-slate-400 ml-1.5">
                                  ({entry.completed}/{entry.totalApplicable})
                                </span>
                              </div>
                            </div>
                            <div className="relative h-2.5 bg-slate-100 rounded-sm overflow-hidden">
                              <div
                                className={`h-full transition-all duration-200 ${meta.barBg}`}
                                style={{ width: `${Math.min(100, entry.rate)}%` }}
                              />
                              <div
                                aria-hidden="true"
                                title="Mốc đạt chuẩn 90%"
                                className="absolute top-0 bottom-0 left-[90%] w-px border-l border-dashed border-slate-500/70"
                              />
                            </div>
                          </button>
                        );
                      })}
                </div>
              </div>

              {/* Frequency Breakdown Strip */}
              <div className="mt-6 pt-4 border-t border-slate-100">
                <p className="text-xs font-semibold text-slate-700 mb-3">
                  Tiến độ hoàn thành theo định kỳ thực hiện
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {stats.frequencyBreakdown.map((freq) => {
                    const meta = STATUS_META[freq.status];
                    return (
                      <div key={freq.frequency} className="space-y-1.5">
                        <div className="flex items-baseline justify-between gap-2 text-xs">
                          <span className="font-medium text-slate-700 whitespace-nowrap">
                            {FREQUENCY_LABELS[freq.frequency]}
                          </span>
                          <span className={`font-mono font-semibold tabular-nums ${meta.textClass}`}>
                            {freq.totalApplicable > 0 ? `${freq.rate.toFixed(1)}%` : '—'}
                          </span>
                        </div>
                        <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full transition-all duration-200 ${meta.barBg}`}
                            style={{ width: `${Math.min(100, freq.rate)}%` }}
                          />
                        </div>
                        <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                          {freq.completed}/{freq.totalApplicable} lượt · {freq.itemCount} HM
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Row 2: Daily Execution Timeline Column Chart */}
          <div className="p-6 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Biểu đồ tiến độ thực hiện 5S theo ngày — Tháng{' '}
                  {String(stats.month).padStart(2, '0')}/{stats.year}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Chọn một cột ngày để xem chi tiết số lượt đã hoàn thành và còn thiếu trong ngày đó
                </p>
              </div>

              {/* Inline Legend */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600">
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span aria-hidden="true" className="w-2.5 h-2.5 rounded-xs bg-emerald-600" />
                  ≥ 90% Đạt chuẩn
                </span>
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span aria-hidden="true" className="w-2.5 h-2.5 rounded-xs bg-amber-500" />
                  70–89% Cần cải thiện
                </span>
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span aria-hidden="true" className="w-2.5 h-2.5 rounded-xs bg-red-500" />
                  &lt; 70% Chưa đạt
                </span>
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span aria-hidden="true" className="w-2.5 h-2.5 rounded-xs bg-slate-200 border border-slate-300" />
                  Không áp dụng
                </span>
              </div>
            </div>

            {/* Selected Day Readout Strip */}
            {inspectedDayPoint && (
              <div
                data-testid="daily-chart-readout"
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-2.5 rounded-lg bg-slate-50 border border-slate-200/80 text-xs"
              >
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-slate-700">
                  <span className="font-mono font-bold text-slate-900">
                    Ngày {String(inspectedDayPoint.day).padStart(2, '0')}/
                    {String(stats.month).padStart(2, '0')} ({inspectedDayPoint.weekday})
                  </span>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  {inspectedDayPoint.applicable === 0 ? (
                    <span className="text-slate-500">
                      Không phát sinh hạng mục áp dụng (ngày nghỉ / ngoài lịch định kỳ)
                    </span>
                  ) : (
                    <>
                      <span className="font-mono tabular-nums">
                        Hoàn thành{' '}
                        <strong className="text-slate-900">
                          {inspectedDayPoint.completed}/{inspectedDayPoint.applicable}
                        </strong>{' '}
                        lượt ({inspectedDayPoint.rate.toFixed(1)}%)
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span
                        className={`font-mono tabular-nums ${
                          inspectedDayPoint.missing > 0 ? 'text-amber-700 font-medium' : 'text-emerald-700 font-medium'
                        }`}
                      >
                        {inspectedDayPoint.missing > 0
                          ? `Còn thiếu ${inspectedDayPoint.missing} lượt`
                          : 'Hoàn tất 100%'}
                      </span>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 font-mono tabular-nums shrink-0">
                  {stats.peakDay && (
                    <span>
                      Cao nhất: N{String(stats.peakDay.day).padStart(2, '0')} (
                      {stats.peakDay.rate.toFixed(0)}%)
                    </span>
                  )}
                  {stats.lowestApplicableDay && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>
                        Thấp nhất: N{String(stats.lowestApplicableDay.day).padStart(2, '0')} (
                        {stats.lowestApplicableDay.rate.toFixed(0)}%)
                      </span>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Column Chart */}
            <div className="overflow-x-auto pb-1">
              <div className="min-w-[680px]">
                <div className="pt-2">
                  {/* Plot Area (exact 0%–100% height reference) */}
                  <div className="relative h-40 border-b border-slate-200">
                    {/* 90% and 50% horizontal guide lines aligned strictly to plot area */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-[10%] border-t border-dashed border-emerald-600/50 flex justify-end z-10"
                    >
                      <span className="text-[10px] font-mono text-emerald-700 bg-white/95 px-1 -mt-2">
                        90%
                      </span>
                    </div>
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-[50%] border-t border-slate-200/80 flex justify-end z-10"
                    >
                      <span className="text-[10px] font-mono text-slate-400 bg-white/95 px-1 -mt-2">
                        50%
                      </span>
                    </div>

                    {/* Columns */}
                    <div
                      className="relative grid gap-1 items-end h-full px-1 pr-9"
                      style={{
                        gridTemplateColumns: `repeat(${stats.dailySeries.length}, minmax(0, 1fr))`,
                      }}
                    >
                      {stats.dailySeries.map((pt) => {
                        const isSelected = pt.day === clampedDay;
                        const barHeightPct =
                          pt.applicable === 0 ? 8 : Math.max(4, Math.round(pt.rate));
                        const barColor =
                          pt.applicable === 0
                            ? 'bg-slate-200/80'
                            : pt.status === 'pass'
                              ? 'bg-emerald-600'
                              : pt.status === 'warning'
                                ? 'bg-amber-500'
                                : pt.completed === 0
                                  ? 'bg-red-200 border border-red-400'
                                  : 'bg-red-500';

                        return (
                          <button
                            key={pt.day}
                            type="button"
                            aria-pressed={isSelected}
                            aria-label={`Ngày ${pt.day}/${stats.month} (${pt.weekday}): ${
                              pt.applicable === 0
                                ? 'không áp dụng'
                                : `hoàn thành ${pt.completed}/${pt.applicable} (${pt.rate.toFixed(1)}%)`
                            }`}
                            onClick={() => onChangeDay(pt.day)}
                            className={`group h-full flex flex-col justify-end items-center rounded-t px-0.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                              isSelected ? 'bg-teal-50/90' : 'hover:bg-slate-50'
                            }`}
                          >
                            <div
                              className={`w-full max-w-[16px] rounded-t-xs transition-all duration-150 ${barColor} ${
                                isSelected ? 'ring-2 ring-teal-700 ring-offset-1' : ''
                              }`}
                              style={{ height: `${barHeightPct}%` }}
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* X-axis day numbers & weekdays */}
                  <div
                    className="grid gap-1 px-1 pr-9 pt-1.5"
                    style={{
                      gridTemplateColumns: `repeat(${stats.dailySeries.length}, minmax(0, 1fr))`,
                    }}
                  >
                    {stats.dailySeries.map((pt) => {
                      const isSelected = pt.day === clampedDay;
                      const isSunday = pt.weekday === 'CN';
                      const isFriday = pt.weekday === 'T6';
                      return (
                        <div
                          key={pt.day}
                          className="flex flex-col items-center leading-tight select-none"
                        >
                          <span
                            className={`font-mono text-[10px] tabular-nums ${
                              isSelected
                                ? 'font-bold text-teal-800'
                                : isSunday
                                  ? 'text-slate-400'
                                  : 'text-slate-600'
                            }`}
                          >
                            {pt.day}
                          </span>
                          <span
                            className={`text-[9px] ${
                              isFriday
                                ? 'font-semibold text-teal-700'
                                : isSunday
                                  ? 'text-slate-300'
                                  : 'text-slate-400'
                            }`}
                          >
                            {pt.weekday}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Row 3: Actionable Attention Items (< 90%) */}
          <div className="p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Hạng mục cần ưu tiên hoàn thiện ({stats.attentionItems.length})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Các hạng mục dưới ngưỡng 90% trong phạm vi lọc — mở phiếu BHVS 002/1 để thực hiện bổ sung
                </p>
              </div>

              {stats.attentionItems.length > 6 && (
                <button
                  type="button"
                  onClick={() => setShowAllAttention((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-900 whitespace-nowrap"
                >
                  {showAllAttention ? (
                    <>
                      Thu gọn
                      <ChevronUp className="w-3.5 h-3.5" />
                    </>
                  ) : (
                    <>
                      Xem toàn bộ {stats.attentionItems.length} hạng mục
                      <ChevronDown className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              )}
            </div>

            {stats.attentionItems.length === 0 ? (
              <div className="flex items-center gap-2.5 px-4 py-3 rounded-lg bg-emerald-50/70 border border-emerald-200/80 text-xs text-emerald-900">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  Toàn bộ <strong className="font-mono">{stats.scopeItemCount}</strong> hạng mục
                  trong phạm vi đang đạt chuẩn 5S (≥ 90%).
                </span>
              </div>
            ) : (
              <div className="overflow-x-auto -mx-6">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-y border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                      <th className="py-2.5 px-6 whitespace-nowrap">Vị trí / Thiết bị &amp; Khu vực</th>
                      <th className="py-2.5 px-4 whitespace-nowrap">Định kỳ</th>
                      <th className="py-2.5 px-4 whitespace-nowrap">Người thực hiện</th>
                      <th className="py-2.5 px-4 text-right whitespace-nowrap">Còn thiếu</th>
                      <th className="py-2.5 px-4 text-right whitespace-nowrap">Tỷ lệ tháng</th>
                      <th className="py-2.5 px-4 whitespace-nowrap">Trạng thái</th>
                      <th className="py-2.5 px-6 text-right whitespace-nowrap">Phiếu chấm</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {visibleAttentionItems.map((entry) => {
                      const meta = STATUS_META[entry.status];
                      return (
                        <tr key={entry.item.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-6">
                            <div className="font-medium text-slate-900">{entry.item.equipment}</div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              <span className="font-mono">{entry.areaCode}</span>
                              <span className="mx-1.5" aria-hidden="true">
                                ·
                              </span>
                              <span>{entry.areaName}</span>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                            {FREQUENCY_LABELS[entry.item.frequency]}
                          </td>
                          <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                            {entry.item.assignee}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700 font-semibold whitespace-nowrap">
                            {entry.missing} lượt
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-2">
                              <div className="w-16 h-1.5 bg-slate-200 rounded-full overflow-hidden hidden sm:block">
                                <div
                                  className={`h-full ${meta.barBg}`}
                                  style={{ width: `${Math.min(100, entry.rate)}%` }}
                                />
                              </div>
                              <span className="font-mono font-semibold text-slate-900 tabular-nums w-11 text-right">
                                {entry.rate.toFixed(1)}%
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <CompactStatusLabel status={entry.status} />
                          </td>
                          <td className="py-3 px-6 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => onOpenBhvs(entry.item.areaId)}
                              className="inline-flex items-center gap-1 font-semibold text-teal-700 hover:text-teal-900 whitespace-nowrap"
                            >
                              Mở BHVS 002/1
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
