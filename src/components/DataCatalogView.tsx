import { useMemo, useState } from 'react';
import { FolderPlus, Lock, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import type { Area, ChecklistItem, FiveSState, Frequency } from '../types/fiveS';
import { FREQUENCY_LABELS, FREQUENCY_RULE_HINTS, sortAreasByCode } from '../utils/fiveSLogic';

interface DataCatalogViewProps {
  state: FiveSState;
  selectedAreaId: string;
  canManageCatalog: boolean;
  onSelectArea: (areaId: string) => void;
  onAddArea: () => void;
  onEditArea: (area: Area) => void;
  onDeleteArea: (areaId: string) => void;
  onAddItem: (areaId: string) => void;
  onEditItem: (item: ChecklistItem) => void;
  onDeleteItem: (itemId: string) => void;
}

export function DataCatalogView({
  state,
  selectedAreaId,
  canManageCatalog,
  onSelectArea,
  onAddArea,
  onEditArea,
  onDeleteArea,
  onAddItem,
  onEditItem,
  onDeleteItem,
}: DataCatalogViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [freqFilter, setFreqFilter] = useState<'all' | Frequency>('all');
  const [confirmDeleteAreaId, setConfirmDeleteAreaId] = useState<string | null>(null);
  const [confirmDeleteItemId, setConfirmDeleteItemId] = useState<string | null>(null);

  const sortedAreas = useMemo(() => sortAreasByCode(state.areas), [state.areas]);

  const activeArea =
    sortedAreas.find((a) => a.id === selectedAreaId) ?? sortedAreas[0] ?? null;

  const areaItems = useMemo(() => {
    if (!activeArea) return [];
    const q = searchQuery.trim().toLowerCase();
    return state.items.filter((item) => {
      if (item.areaId !== activeArea.id) return false;
      if (freqFilter !== 'all' && item.frequency !== freqFilter) return false;
      if (!q) return true;
      return (
        item.equipment.toLowerCase().includes(q) ||
        item.assignee.toLowerCase().includes(q)
      );
    });
  }, [state.items, activeArea, searchQuery, freqFilter]);

  const itemCountByArea = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const item of state.items) {
      counts[item.areaId] = (counts[item.areaId] ?? 0) + 1;
    }
    return counts;
  }, [state.items]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-slate-500">
            <span className="font-mono font-semibold text-teal-800">DATA</span> · Dữ liệu gốc chuẩn hóa 3 cột: Định kỳ · Vị trí/Thiết bị · Người thực hiện
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Quản trị danh mục khu vực &amp; hạng mục 5S
          </h1>
        </div>

        {canManageCatalog && (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onAddArea}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
            >
              <FolderPlus className="w-4 h-4 text-slate-500" />
              Thêm khu vực
            </button>
            <button
              type="button"
              onClick={() => activeArea && onAddItem(activeArea.id)}
              disabled={!activeArea}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Thêm hạng mục
            </button>
          </div>
        )}
      </div>

      {!canManageCatalog && (
        <div className="rounded-xl border border-slate-200 bg-slate-100/80 px-4 py-3 flex items-center gap-2.5 text-xs text-slate-700">
          <Lock className="w-4 h-4 shrink-0 text-slate-500" />
          <span>
            Danh mục khu vực và hạng mục kiểm tra 5S chỉ do <strong>Quản trị viên</strong> chỉnh
            sửa. Tài khoản của bạn chỉ có quyền xem tại trang này.
          </span>
        </div>
      )}

      {/* 2-Column Split: Area Directory (left) + Structured Item Table (right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Areas Directory */}
        <section
          aria-labelledby="data-areas-heading"
          className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden"
        >
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
            <h2 id="data-areas-heading" className="text-sm font-bold text-slate-900">
              Danh sách khu vực ({state.areas.length})
            </h2>
          </div>

          <div className="divide-y divide-slate-100">
            {sortedAreas.map((area) => {
              const isActive = activeArea?.id === area.id;
              const isConfirming = confirmDeleteAreaId === area.id;
              return (
                <div
                  key={area.id}
                  className={`p-4 transition-colors ${isActive ? 'bg-teal-50/60' : 'hover:bg-slate-50'}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectArea(area.id)}
                      className="text-left flex-1 min-w-0"
                    >
                      <div className="font-mono text-xs font-semibold text-teal-800">{area.code}</div>
                      <div className="font-semibold text-sm text-slate-900 mt-0.5 leading-snug">
                        {area.name}
                      </div>
                      <div className="text-xs text-slate-500 mt-1">
                        {area.department} · {area.supervisor}
                      </div>
                      <div className="text-xs font-mono text-slate-400 mt-1 tabular-nums">
                        {itemCountByArea[area.id] ?? 0} hạng mục
                      </div>
                    </button>

                    {canManageCatalog && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onEditArea(area)}
                          aria-label={`Chỉnh sửa khu vực ${area.name}`}
                          className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteAreaId(isConfirming ? null : area.id)}
                          aria-label={`Xóa khu vực ${area.name}`}
                          className="p-1.5 rounded-md text-slate-400 hover:text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {canManageCatalog && isConfirming && (
                    <div className="mt-3 pt-3 border-t border-slate-200 flex items-center justify-between gap-2 text-xs">
                      <span className="text-red-700 font-medium">Xóa khu vực và toàn bộ hạng mục?</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteAreaId(null)}
                          className="px-2 py-1 text-slate-600 hover:text-slate-900"
                        >
                          Hủy
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteArea(area.id);
                            setConfirmDeleteAreaId(null);
                          }}
                          className="px-2.5 py-1 font-semibold text-white bg-red-600 rounded hover:bg-red-700"
                        >
                          Xác nhận xóa
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Right: Structured Item Table for Selected Area */}
        <section
          aria-labelledby="data-items-heading"
          className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden"
        >
          <div className="p-5 border-b border-slate-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 id="data-items-heading" className="text-base font-bold text-slate-900">
                  {activeArea ? `${activeArea.code} — ${activeArea.name}` : 'Chưa chọn khu vực'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Mọi cập nhật tại đây sẽ đồng bộ tức thời sang biểu mẫu BHVS 002/1 và Dashboard
                </p>
              </div>
              {canManageCatalog && activeArea && (
                <button
                  type="button"
                  onClick={() => onAddItem(activeArea.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Bổ sung hạng mục
                </button>
              )}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
                {(
                  [
                    { id: 'all', label: 'Tất cả' },
                    { id: 'daily', label: 'Hàng ngày' },
                    { id: 'weekly', label: 'Hàng tuần' },
                    { id: 'monthly', label: 'Hàng tháng' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setFreqFilter(t.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      freqFilter === t.id
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="relative flex-1 sm:max-w-xs">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Lọc thiết bị hoặc nhân sự..."
                  aria-label="Lọc danh mục thiết bị trong DATA"
                  className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
            </div>
          </div>

          {areaItems.length === 0 ? (
            <div className="p-12 text-center">
              <p className="text-sm font-medium text-slate-700">
                Chưa có hạng mục nào hiển thị trong bảng khu vực này.
              </p>
              {canManageCatalog && activeArea && (
                <button
                  type="button"
                  onClick={() => onAddItem(activeArea.id)}
                  className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800"
                >
                  <Plus className="w-4 h-4" />
                  Thêm hạng mục đầu tiên
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-5 w-12">STT</th>
                    <th className="py-3 px-4 w-40">Định kỳ</th>
                    <th className="py-3 px-4">Vị trí / Thiết bị</th>
                    <th className="py-3 px-4">Người thực hiện</th>
                    {canManageCatalog && (
                      <th className="py-3 px-5 text-right w-28">Thao tác</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {areaItems.map((item, idx) => {
                    const isConfirming = confirmDeleteItemId === item.id;
                    return (
                      <tr key={item.id} className="hover:bg-slate-50/80">
                        <td className="py-3.5 px-5 font-mono text-xs text-slate-400 tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="py-3.5 px-4 align-top">
                          <div className="text-xs font-semibold text-slate-800 whitespace-nowrap">
                            {FREQUENCY_LABELS[item.frequency]}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            {FREQUENCY_RULE_HINTS[item.frequency]}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-medium text-slate-900">{item.equipment}</td>
                        <td className="py-3.5 px-4 text-slate-700 whitespace-nowrap">{item.assignee}</td>
                        {canManageCatalog && (
                          <td className="py-3.5 px-5 text-right whitespace-nowrap">
                            {isConfirming ? (
                              <div className="inline-flex items-center gap-2 text-xs">
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteItemId(null)}
                                  className="text-slate-500 hover:text-slate-800"
                                >
                                  Hủy
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteItem(item.id);
                                    setConfirmDeleteItemId(null);
                                  }}
                                  className="font-semibold text-red-700 hover:text-red-900"
                                >
                                  Xóa
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => onEditItem(item)}
                                  aria-label={`Sửa hạng mục ${item.equipment}`}
                                  className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteItemId(item.id)}
                                  aria-label={`Xóa hạng mục ${item.equipment}`}
                                  className="p-1.5 rounded-md text-slate-400 hover:text-red-700 hover:bg-red-50"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
