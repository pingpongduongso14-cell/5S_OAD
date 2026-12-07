import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  FolderPlus,
  Plus,
  XCircle,
} from 'lucide-react';
import type { ComplianceStatus, FiveSState } from '../types/fiveS';
import {
  STATUS_LABELS,
  computeSystemCompliance,
  createStorageKey,
  formatMonthLabel,
} from '../utils/fiveSLogic';
import { FiveSVisualStats } from './FiveSVisualStats';

interface DashboardViewProps {
  state: FiveSState;
  monthKey: string;
  selectedAreaId: string;
  selectedDay: number;
  canManageCatalog: boolean;
  canEditArea: (areaId: string) => boolean;
  isScopedAuditor: boolean;
  onChangeMonth: (monthKey: string) => void;
  onSelectArea: (areaId: string) => void;
  onChangeDay: (day: number) => void;
  onOpenBhvs: (areaId: string) => void;
  onOpenAddArea: () => void;
  onOpenAddItem: (areaId?: string) => void;
}

function StatusText({ status }: { status: ComplianceStatus }) {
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

export function DashboardView({
  state,
  monthKey,
  selectedAreaId,
  selectedDay,
  canManageCatalog,
  canEditArea,
  isScopedAuditor,
  onChangeMonth,
  onSelectArea,
  onChangeDay,
  onOpenBhvs,
  onOpenAddArea,
  onOpenAddItem,
}: DashboardViewProps) {
  const [areaFilter, setAreaFilter] = useState<'all' | string>('all');

  const systemStats = useMemo(
    () => computeSystemCompliance(state, monthKey),
    [state, monthKey],
  );

  const evidenceCountForMonth = useMemo(() => {
    return state.areas.filter((a) => {
      const ev = state.evidence[createStorageKey(monthKey, a.id)];
      return Boolean(ev && (ev.beforeImage || ev.afterImage));
    }).length;
  }, [state.areas, state.evidence, monthKey]);

  return (
    <div className="space-y-8">
      {/* Workspace Toolbar: Month and Area/Item actions */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Nhánh B · Tổng hợp &amp; Thống kê trực quan tuân thủ 5S
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Bảng điều khiển vệ sinh 5S — {formatMonthLabel(monthKey)}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label htmlFor="dash-month" className="text-xs font-medium text-slate-600 whitespace-nowrap">
              Tháng/Năm
            </label>
            <input
              id="dash-month"
              type="month"
              value={monthKey}
              onChange={(e) => e.target.value && onChangeMonth(e.target.value)}
              className="px-3 py-1.5 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>

          {canManageCatalog && (
            <>
              <button
                type="button"
                onClick={onOpenAddArea}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <FolderPlus className="w-4 h-4 text-slate-500" />
                Thêm khu vực
              </button>

              <button
                type="button"
                onClick={() => onOpenAddItem(areaFilter !== 'all' ? areaFilter : selectedAreaId)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                Thêm hạng mục
              </button>
            </>
          )}
        </div>
      </div>

      {/* KPI Strip: Flat single-elevation hairline grid */}
      <section aria-label="Tổng hợp chỉ số tuân thủ 5S" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Tỷ lệ tuân thủ toàn hệ thống</p>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="font-mono text-3xl font-bold text-slate-900 tabular-nums">
              {systemStats.rate.toFixed(1)}%
            </span>
            <StatusText status={systemStats.status} />
          </div>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            {systemStats.completed} / {systemStats.totalApplicable} lượt áp dụng hoàn tất
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Khu vực đạt chuẩn (≥ 90%)</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-bold text-slate-900 tabular-nums">
              {systemStats.areasMeetingTarget}
            </span>
            <span className="text-sm text-slate-500 tabular-nums">
              / <span className="font-mono">{systemStats.totalAreas}</span> khu vực
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Đồng bộ trực tiếp với biểu mẫu BHVS 002/1
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Danh mục kiểm tra đang theo dõi</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-bold text-slate-900 tabular-nums">
              {systemStats.totalItems}
            </span>
            <span className="text-xs text-slate-500">hạng mục</span>
          </div>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            Ngày: {state.items.filter((i) => i.frequency === 'daily').length} · Tuần:{' '}
            {state.items.filter((i) => i.frequency === 'weekly').length} · Tháng:{' '}
            {state.items.filter((i) => i.frequency === 'monthly').length}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Minh chứng Trước / Sau 5S</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-bold text-slate-900 tabular-nums">
              {evidenceCountForMonth}
            </span>
            <span className="text-sm text-slate-500 tabular-nums">
              / <span className="font-mono">{systemStats.totalAreas}</span> khu vực có ảnh
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Tự động hiển thị tại <span className="font-mono">BHVS 002/1!B48:AF54</span>
          </p>
        </div>
      </section>

      {/* Area Compliance Matrix Table */}
      <section aria-labelledby="area-overview-heading" className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 id="area-overview-heading" className="text-base font-bold text-slate-900">
              Tổng hợp tuân thủ theo khu vực
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Chọn một khu vực để lọc biểu đồ thống kê trực quan bên dưới hoặc mở phiếu chấm chi tiết BHVS 002/1
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                <th className="py-3 px-6">Khu vực kiểm tra</th>
                <th className="py-3 px-4">Phụ trách</th>
                <th className="py-3 px-4 text-right">Hạng mục</th>
                <th className="py-3 px-4 text-right">Hoàn thành / Áp dụng</th>
                <th className="py-3 px-4 text-right">Tỷ lệ tuân thủ</th>
                <th className="py-3 px-4">Trạng thái</th>
                <th className="py-3 px-6 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {state.areas.map((area) => {
                const stats = systemStats.perArea[area.id];
                const isSelected = areaFilter === area.id;
                return (
                  <tr
                    key={area.id}
                    className={`transition-colors ${
                      isSelected ? 'bg-teal-50/50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-3.5 px-6">
                      <button
                        type="button"
                        onClick={() => {
                          setAreaFilter(isSelected ? 'all' : area.id);
                          onSelectArea(area.id);
                        }}
                        className="text-left group"
                      >
                        <span className="font-semibold text-slate-900 group-hover:text-teal-800 flex items-center gap-2">
                          <span>{area.name}</span>
                          {isScopedAuditor && canEditArea(area.id) && (
                            <span className="rounded bg-teal-50 border border-teal-200 px-1.5 py-0.5 text-[10px] font-semibold text-teal-800 whitespace-nowrap">
                              Phân công
                            </span>
                          )}
                        </span>
                        <span className="text-xs text-slate-500">
                          <span className="font-mono">{area.code}</span> · {area.department}
                        </span>
                      </button>
                    </td>
                    <td className="py-3.5 px-4 text-slate-700 whitespace-nowrap">{area.supervisor}</td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {stats?.itemCount ?? 0}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {stats?.completed ?? 0} / {stats?.totalApplicable ?? 0}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center justify-end gap-2.5">
                        <div className="w-20 h-1.5 bg-slate-200 rounded-full overflow-hidden hidden sm:block">
                          <div
                            className={`h-full transition-all ${
                              stats?.status === 'pass'
                                ? 'bg-emerald-600'
                                : stats?.status === 'warning'
                                  ? 'bg-amber-600'
                                  : 'bg-red-600'
                            }`}
                            style={{ width: `${Math.min(100, stats?.rate ?? 0)}%` }}
                          />
                        </div>
                        <span className="font-mono font-semibold tabular-nums text-slate-900 w-12 text-right">
                          {(stats?.rate ?? 0).toFixed(1)}%
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusText status={stats?.status ?? 'pending'} />
                    </td>
                    <td className="py-3.5 px-6 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenBhvs(area.id)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-900 whitespace-nowrap"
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
      </section>

      {/* Visual 5S Execution Status Analytics */}
      <FiveSVisualStats
        state={state}
        monthKey={monthKey}
        areaFilter={areaFilter}
        selectedDay={selectedDay}
        onChangeAreaFilter={setAreaFilter}
        onSelectArea={onSelectArea}
        onChangeDay={onChangeDay}
        onOpenBhvs={onOpenBhvs}
      />
    </div>
  );
}
