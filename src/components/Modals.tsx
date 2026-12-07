import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { Area, ChecklistItem, Frequency } from '../types/fiveS';
import {
  FREQUENCY_LABELS,
  FREQUENCY_RULE_HINTS,
  validateAreaInput,
  validateChecklistItemInput,
} from '../utils/fiveSLogic';

interface AreaModalProps {
  open: boolean;
  editingArea: Area | null;
  existingAreas: Area[];
  onClose: () => void;
  onSave: (data: { code: string; name: string; department: string; supervisor: string }, editingId?: string) => void;
}

const DEFAULT_LAB_OPTIONS = ['Sinh', 'Hóa'];
const DEFAULT_SUPERVISOR_OPTIONS = ['THAVŨ'];

const CUSTOM_LAB_VALUE = '__custom_lab__';
const CUSTOM_SUPERVISOR_VALUE = '__custom_supervisor__';

export function AreaModal({
  open,
  editingArea,
  existingAreas,
  onClose,
  onSave,
}: AreaModalProps) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [department, setDepartment] = useState('');
  const [isCustomLab, setIsCustomLab] = useState(false);
  const [supervisor, setSupervisor] = useState('');
  const [isCustomSupervisor, setIsCustomSupervisor] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const labOptions = DEFAULT_LAB_OPTIONS;
  const supervisorOptions = DEFAULT_SUPERVISOR_OPTIONS;

  useEffect(() => {
    if (open) {
      if (editingArea) {
        const trimmedDept = editingArea.department.trim();
        const isPresetDept = DEFAULT_LAB_OPTIONS.includes(trimmedDept);
        const trimmedSup = editingArea.supervisor.trim();
        const isPresetSup = DEFAULT_SUPERVISOR_OPTIONS.includes(trimmedSup);
        setCode(editingArea.code);
        setName(editingArea.name);
        setDepartment(trimmedDept);
        setIsCustomLab(Boolean(trimmedDept) && !isPresetDept);
        setSupervisor(trimmedSup);
        setIsCustomSupervisor(Boolean(trimmedSup) && !isPresetSup);
      } else {
        const nextNum = String(existingAreas.length + 1).padStart(2, '0');
        setCode(`KV-${nextNum}`);
        setName('');
        setDepartment(DEFAULT_LAB_OPTIONS[0]);
        setIsCustomLab(false);
        setSupervisor(DEFAULT_SUPERVISOR_OPTIONS[0]);
        setIsCustomSupervisor(false);
      }
      setErrors({});
    }
  }, [open, editingArea, existingAreas.length]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = validateAreaInput({ code, name, department, supervisor }, existingAreas, editingArea?.id);
    if (!res.valid) {
      setErrors(res.errors);
      return;
    }
    onSave(
      {
        code: code.trim(),
        name: name.trim(),
        department: department.trim(),
        supervisor: supervisor.trim(),
      },
      editingArea?.id,
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="area-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl bg-white border border-slate-200 shadow-lg">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 id="area-modal-title" className="text-lg font-bold text-slate-900">
            {editingArea ? 'Chỉnh sửa thông tin khu vực' : 'Thêm khu vực 5S mới'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại khu vực"
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="area-code" className="block text-sm font-medium text-slate-700 mb-1">
                Mã khu vực
              </label>
              <input
                id="area-code"
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="KV-05"
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
              />
              {errors.code && <p className="mt-1 text-xs text-red-700">{errors.code}</p>}
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="area-name" className="block text-sm font-medium text-slate-700 mb-1">
                Tên khu vực kiểm tra
              </label>
              <input
                id="area-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ví dụ: Xưởng Đóng gói – Line B"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
              />
              {errors.name && <p className="mt-1 text-xs text-red-700">{errors.name}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="area-dept" className="block text-sm font-medium text-slate-700 mb-1">
                Lab
              </label>
              <select
                id="area-dept"
                value={isCustomLab ? CUSTOM_LAB_VALUE : department}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === CUSTOM_LAB_VALUE) {
                    setIsCustomLab(true);
                    setDepartment('');
                  } else {
                    setIsCustomLab(false);
                    setDepartment(val);
                  }
                }}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
              >
                <option value="" disabled>
                  -- Chọn Lab --
                </option>
                {labOptions.map((lab) => (
                  <option key={lab} value={lab}>
                    {lab}
                  </option>
                ))}
                <option value={CUSTOM_LAB_VALUE}>+ Khác (nhập tên Lab mới)...</option>
              </select>
              {isCustomLab && (
                <input
                  type="text"
                  aria-label="Nhập tên Lab mới"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="Nhập tên Lab mới..."
                  className="mt-2 w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
                />
              )}
              {errors.department && <p className="mt-1 text-xs text-red-700">{errors.department}</p>}
            </div>

            <div>
              <label htmlFor="area-supervisor" className="block text-sm font-medium text-slate-700 mb-1">
                Người phụ trách chính
              </label>
              <select
                id="area-supervisor"
                value={isCustomSupervisor ? CUSTOM_SUPERVISOR_VALUE : supervisor}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === CUSTOM_SUPERVISOR_VALUE) {
                    setIsCustomSupervisor(true);
                    setSupervisor('');
                  } else {
                    setIsCustomSupervisor(false);
                    setSupervisor(val);
                  }
                }}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
              >
                <option value="" disabled>
                  -- Chọn người phụ trách --
                </option>
                {supervisorOptions.map((person) => (
                  <option key={person} value={person}>
                    {person}
                  </option>
                ))}
                <option value={CUSTOM_SUPERVISOR_VALUE}>+ Khác (nhập tên người mới)...</option>
              </select>
              {isCustomSupervisor && (
                <input
                  type="text"
                  aria-label="Nhập tên người phụ trách mới"
                  value={supervisor}
                  onChange={(e) => setSupervisor(e.target.value)}
                  placeholder="Nhập tên người mới..."
                  className="mt-2 w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
                />
              )}
              {errors.supervisor && <p className="mt-1 text-xs text-red-700">{errors.supervisor}</p>}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap"
            >
              {editingArea ? 'Lưu thay đổi' : 'Tạo khu vực'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface ItemModalProps {
  open: boolean;
  areas: Area[];
  defaultAreaId: string;
  editingItem: ChecklistItem | null;
  onClose: () => void;
  onSave: (
    data: { areaId: string; frequency: Frequency; equipment: string; assignee: string },
    editingId?: string,
  ) => void;
}

export function ItemModal({
  open,
  areas,
  defaultAreaId,
  editingItem,
  onClose,
  onSave,
}: ItemModalProps) {
  const [areaId, setAreaId] = useState(defaultAreaId);
  const [frequency, setFrequency] = useState<Frequency>('daily');
  const [equipment, setEquipment] = useState('');
  const [assignee, setAssignee] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (open) {
      if (editingItem) {
        setAreaId(editingItem.areaId);
        setFrequency(editingItem.frequency);
        setEquipment(editingItem.equipment);
        setAssignee(editingItem.assignee);
      } else {
        setAreaId(defaultAreaId || areas[0]?.id || '');
        setFrequency('daily');
        setEquipment('');
        setAssignee('');
      }
      setErrors({});
    }
  }, [open, editingItem, defaultAreaId, areas]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = validateChecklistItemInput({ areaId, frequency, equipment, assignee });
    if (!res.valid) {
      setErrors(res.errors);
      return;
    }
    onSave(
      {
        areaId,
        frequency,
        equipment: equipment.trim(),
        assignee: assignee.trim(),
      },
      editingItem?.id,
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="item-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl bg-white border border-slate-200 shadow-lg">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 id="item-modal-title" className="text-lg font-bold text-slate-900">
            {editingItem ? 'Chỉnh sửa hạng mục 5S' : 'Thêm hạng mục vệ sinh 5S'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại hạng mục"
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-6 space-y-4">
          <div>
            <label htmlFor="item-area" className="block text-sm font-medium text-slate-700 mb-1">
              Khu vực áp dụng
            </label>
            <select
              id="item-area"
              value={areaId}
              onChange={(e) => setAreaId(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
            >
              {areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} — {a.name}
                </option>
              ))}
            </select>
            {errors.areaId && <p className="mt-1 text-xs text-red-700">{errors.areaId}</p>}
          </div>

          <div>
            <label htmlFor="item-frequency" className="block text-sm font-medium text-slate-700 mb-1">
              Định kỳ thực hiện
            </label>
            <select
              id="item-frequency"
              value={frequency}
              onChange={(e) => setFrequency(e.target.value as Frequency)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
            >
              {(['daily', 'weekly', 'monthly'] as Frequency[]).map((freq) => (
                <option key={freq} value={freq}>
                  {FREQUENCY_LABELS[freq]} — {FREQUENCY_RULE_HINTS[freq]}
                </option>
              ))}
            </select>
            {errors.frequency && <p className="mt-1 text-xs text-red-700">{errors.frequency}</p>}
          </div>

          <div>
            <label htmlFor="item-equipment" className="block text-sm font-medium text-slate-700 mb-1">
              Vị trí / Thiết bị cần thực hiện 5S
            </label>
            <input
              id="item-equipment"
              type="text"
              value={equipment}
              onChange={(e) => setEquipment(e.target.value)}
              placeholder="Ví dụ: Bàn thao tác lắp ráp & bảng treo dụng cụ"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
            />
            {errors.equipment && <p className="mt-1 text-xs text-red-700">{errors.equipment}</p>}
          </div>

          <div>
            <label htmlFor="item-assignee" className="block text-sm font-medium text-slate-700 mb-1">
              Người thực hiện
            </label>
            <input
              id="item-assignee"
              type="text"
              value={assignee}
              onChange={(e) => setAssignee(e.target.value)}
              placeholder="Họ tên nhân sự phụ trách"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
            />
            {errors.assignee && <p className="mt-1 text-xs text-red-700">{errors.assignee}</p>}
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap"
            >
              {editingItem ? 'Lưu thay đổi' : 'Thêm hạng mục'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
