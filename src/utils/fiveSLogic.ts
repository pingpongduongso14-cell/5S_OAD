import type {
  Area,
  AreaChecksMap,
  AreaComplianceResult,
  ChecklistItem,
  ComplianceStatus,
  FiveSState,
  Frequency,
  ItemComplianceResult,
  ValidationResult,
} from '../types/fiveS';

export const FREQUENCY_LABELS: Record<Frequency, string> = {
  daily: 'Hàng ngày',
  weekly: 'Hàng tuần',
  monthly: 'Hàng tháng',
};

export const FREQUENCY_RULE_HINTS: Record<Frequency, string> = {
  daily: 'Thứ 2 – Thứ 7 (CN không áp dụng)',
  weekly: 'Thứ 6 hàng tuần (T6)',
  monthly: 'Ngày cuối tháng',
};

export const STATUS_LABELS: Record<ComplianceStatus, string> = {
  pass: 'Đạt chuẩn 5S',
  warning: 'Cần cải thiện',
  fail: 'Chưa đạt',
  pending: 'Chưa phát sinh',
};

export function createMonthKey(year: number, month: number): string {
  const safeMonth = Math.max(1, Math.min(12, Math.floor(month)));
  return `${year}-${String(safeMonth).padStart(2, '0')}`;
}

export function parseMonthKey(monthKey: string): { year: number; month: number } {
  const parts = monthKey.split('-');
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    return { year: 2026, month: 12 };
  }
  return { year, month };
}

export function createStorageKey(monthKey: string, areaId: string): string {
  return `${monthKey}::${areaId}`;
}

export function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

/**
 * Returns JS weekday (0 = Sunday, 1 = Monday, ..., 5 = Friday, 6 = Saturday)
 */
export function getDayOfWeek(year: number, month: number, day: number): number {
  return new Date(year, month - 1, day).getDay();
}

export function getWeekdayShort(year: number, month: number, day: number): string {
  const map = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  return map[getDayOfWeek(year, month, day)];
}

/**
 * Operational Rule 4 from PHIẾU THEO DÕI 5S:
 * - Hàng ngày (daily): Applicable on working days (Mon–Sat); Sunday (CN) is "-"
 * - Hàng tuần (weekly): Applicable on Fridays (T6) only; other days are "-"
 * - Hàng tháng (monthly): Applicable on the last day of the month; other days are "-"
 */
export function isDayApplicable(
  frequency: Frequency,
  year: number,
  month: number,
  day: number,
): boolean {
  const daysInMonth = getDaysInMonth(year, month);
  if (day < 1 || day > daysInMonth) return false;

  const dow = getDayOfWeek(year, month, day);

  if (frequency === 'daily') {
    return dow !== 0; // Mon–Sat (T2–T7)
  }
  if (frequency === 'weekly') {
    return dow === 5; // Friday (T6)
  }
  // monthly
  return day === daysInMonth;
}

export function getApplicableDays(
  frequency: Frequency,
  year: number,
  month: number,
): number[] {
  const total = getDaysInMonth(year, month);
  const days: number[] = [];
  for (let d = 1; d <= total; d++) {
    if (isDayApplicable(frequency, year, month, d)) {
      days.push(d);
    }
  }
  return days;
}

export function getComplianceStatus(rate: number, totalApplicable: number): ComplianceStatus {
  if (totalApplicable <= 0) return 'pending';
  if (rate >= 90) return 'pass';
  if (rate >= 70) return 'warning';
  return 'fail';
}

export function roundRate(completed: number, totalApplicable: number): number {
  if (totalApplicable <= 0) return 0;
  return Math.round((completed / totalApplicable) * 1000) / 10;
}

/**
 * Computes compliance for a single checklist item in a given month.
 * If cutoffDay is provided (e.g. up to today), only evaluates applicable days <= cutoffDay;
 * by default evaluates the full month (matching BHVS 002/1 columns AE:AF).
 */
export function computeItemCompliance(
  item: ChecklistItem,
  checksMap: AreaChecksMap | undefined,
  year: number,
  month: number,
  cutoffDay?: number,
): ItemComplianceResult {
  const applicableDays = getApplicableDays(item.frequency, year, month).filter((d) =>
    cutoffDay !== undefined ? d <= cutoffDay : true,
  );
  const itemChecks = checksMap?.[item.id] ?? {};

  let completed = 0;
  for (const day of applicableDays) {
    if (itemChecks[String(day)] === true) {
      completed += 1;
    }
  }

  const totalApplicable = applicableDays.length;
  const rate = roundRate(completed, totalApplicable);
  const status = getComplianceStatus(rate, totalApplicable);

  return { completed, totalApplicable, rate, status };
}

export function computeAreaCompliance(
  items: ChecklistItem[],
  checksMap: AreaChecksMap | undefined,
  year: number,
  month: number,
  cutoffDay?: number,
): AreaComplianceResult {
  let totalCompleted = 0;
  let totalApplicable = 0;

  const freqBuckets: Record<Frequency, { completed: number; totalApplicable: number }> = {
    daily: { completed: 0, totalApplicable: 0 },
    weekly: { completed: 0, totalApplicable: 0 },
    monthly: { completed: 0, totalApplicable: 0 },
  };

  for (const item of items) {
    const res = computeItemCompliance(item, checksMap, year, month, cutoffDay);
    totalCompleted += res.completed;
    totalApplicable += res.totalApplicable;
    freqBuckets[item.frequency].completed += res.completed;
    freqBuckets[item.frequency].totalApplicable += res.totalApplicable;
  }

  const makeFreqResult = (freq: Frequency): ItemComplianceResult => {
    const bucket = freqBuckets[freq];
    const rate = roundRate(bucket.completed, bucket.totalApplicable);
    return {
      completed: bucket.completed,
      totalApplicable: bucket.totalApplicable,
      rate,
      status: getComplianceStatus(rate, bucket.totalApplicable),
    };
  };

  const rate = roundRate(totalCompleted, totalApplicable);

  return {
    itemCount: items.length,
    completed: totalCompleted,
    totalApplicable,
    rate,
    status: getComplianceStatus(rate, totalApplicable),
    byFrequency: {
      daily: makeFreqResult('daily'),
      weekly: makeFreqResult('weekly'),
      monthly: makeFreqResult('monthly'),
    },
  };
}

export function computeSystemCompliance(
  state: FiveSState,
  monthKey: string,
  cutoffDay?: number,
): {
  totalAreas: number;
  totalItems: number;
  completed: number;
  totalApplicable: number;
  rate: number;
  status: ComplianceStatus;
  areasMeetingTarget: number;
  perArea: Record<string, AreaComplianceResult>;
} {
  const { year, month } = parseMonthKey(monthKey);
  const perArea: Record<string, AreaComplianceResult> = {};
  let completed = 0;
  let totalApplicable = 0;
  let areasMeetingTarget = 0;

  for (const area of state.areas) {
    const areaItems = state.items.filter((i) => i.areaId === area.id);
    const key = createStorageKey(monthKey, area.id);
    const res = computeAreaCompliance(areaItems, state.checks[key], year, month, cutoffDay);
    perArea[area.id] = res;
    completed += res.completed;
    totalApplicable += res.totalApplicable;
    if (res.status === 'pass') {
      areasMeetingTarget += 1;
    }
  }

  const rate = roundRate(completed, totalApplicable);
  return {
    totalAreas: state.areas.length,
    totalItems: state.items.length,
    completed,
    totalApplicable,
    rate,
    status: getComplianceStatus(rate, totalApplicable),
    areasMeetingTarget,
    perArea,
  };
}

/**
 * Serializes checkbox state for an area into deterministic sorted JSON (LƯU TRỮ 5S).
 * Strips false entries to keep stored JSON compact and clean.
 */
export function serializeAreaChecksJson(
  areaId: string,
  monthKey: string,
  checksMap: AreaChecksMap | undefined,
): string {
  const compact: Record<string, number[]> = {};
  if (checksMap) {
    const sortedItemIds = Object.keys(checksMap).sort();
    for (const itemId of sortedItemIds) {
      const days = Object.entries(checksMap[itemId] ?? {})
        .filter(([, checked]) => checked === true)
        .map(([day]) => Number(day))
        .filter((d) => Number.isInteger(d) && d >= 1 && d <= 31)
        .sort((a, b) => a - b);
      if (days.length > 0) {
        compact[itemId] = days;
      }
    }
  }
  return JSON.stringify(
    {
      schema: 'BHVS-002-1-v1',
      monthKey,
      areaId,
      checkedDaysByItem: compact,
    },
    null,
    2,
  );
}

/**
 * Parses a LƯU TRỮ 5S JSON string back into an AreaChecksMap.
 */
export function parseAreaChecksJson(jsonStr: string): {
  valid: boolean;
  checksMap: AreaChecksMap;
  error?: string;
} {
  try {
    const parsed = JSON.parse(jsonStr);
    if (!parsed || typeof parsed !== 'object' || typeof parsed.checkedDaysByItem !== 'object') {
      return {
        valid: false,
        checksMap: {},
        error: 'Cấu trúc JSON không hợp lệ (thiếu trường checkedDaysByItem).',
      };
    }
    const checksMap: AreaChecksMap = {};
    for (const [itemId, days] of Object.entries(parsed.checkedDaysByItem)) {
      if (!Array.isArray(days)) continue;
      checksMap[itemId] = {};
      for (const d of days) {
        if (typeof d === 'number' && Number.isInteger(d) && d >= 1 && d <= 31) {
          checksMap[itemId][String(d)] = true;
        }
      }
    }
    return { valid: true, checksMap };
  } catch {
    return {
      valid: false,
      checksMap: {},
      error: 'Không thể phân tích cú pháp chuỗi JSON.',
    };
  }
}

export function validateAreaInput(
  input: { code: string; name: string; department: string; supervisor: string },
  existingAreas: Area[],
  editingId?: string,
): ValidationResult {
  const errors: Record<string, string> = {};
  const trimmedCode = input.code.trim();
  const trimmedName = input.name.trim();
  const trimmedDept = input.department.trim();
  const trimmedSup = input.supervisor.trim();

  if (!trimmedCode) {
    errors.code = 'Vui lòng nhập mã khu vực (ví dụ: KV-05).';
  } else if (
    existingAreas.some(
      (a) => a.id !== editingId && a.code.toLowerCase() === trimmedCode.toLowerCase(),
    )
  ) {
    errors.code = 'Mã khu vực này đã tồn tại.';
  }

  if (!trimmedName) {
    errors.name = 'Vui lòng nhập tên khu vực.';
  } else if (
    existingAreas.some(
      (a) => a.id !== editingId && a.name.toLowerCase() === trimmedName.toLowerCase(),
    )
  ) {
    errors.name = 'Tên khu vực này đã tồn tại.';
  }

  if (!trimmedDept) {
    errors.department = 'Vui lòng nhập bộ phận / xưởng phụ trách.';
  }

  if (!trimmedSup) {
    errors.supervisor = 'Vui lòng nhập người phụ trách khu vực.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateChecklistItemInput(input: {
  areaId: string;
  frequency: Frequency;
  equipment: string;
  assignee: string;
}): ValidationResult {
  const errors: Record<string, string> = {};

  if (!input.areaId.trim()) {
    errors.areaId = 'Vui lòng chọn khu vực áp dụng.';
  }
  if (!['daily', 'weekly', 'monthly'].includes(input.frequency)) {
    errors.frequency = 'Định kỳ không hợp lệ.';
  }
  if (!input.equipment.trim()) {
    errors.equipment = 'Vui lòng nhập tên vị trí / thiết bị cần vệ sinh 5S.';
  }
  if (!input.assignee.trim()) {
    errors.assignee = 'Vui lòng nhập tên người thực hiện.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

/**
 * Formats monthKey "2026-12" into "Tháng 12 / 2026"
 */
export function formatMonthLabel(monthKey: string): string {
  const { year, month } = parseMonthKey(monthKey);
  return `Tháng ${String(month).padStart(2, '0')} / ${year}`;
}

/**
 * Returns the nearest applicable day for an item around a target day in the month,
 * useful for quick-audit highlighting on the Dashboard.
 */
export function getRelevantDayForFrequency(
  frequency: Frequency,
  year: number,
  month: number,
  selectedDay: number,
): number {
  const applicable = getApplicableDays(frequency, year, month);
  if (applicable.length === 0) return 1;
  if (applicable.includes(selectedDay)) return selectedDay;
  // Find nearest applicable day <= selectedDay, otherwise first applicable day
  const past = applicable.filter((d) => d <= selectedDay);
  if (past.length > 0) return past[past.length - 1];
  return applicable[0];
}

function extractKvNumber(code: string): number | null {
  const match = code.trim().match(/^kv\s*[-_.\s]?\s*(\d+)/i);
  if (!match) return null;
  const num = Number.parseInt(match[1], 10);
  return Number.isNaN(num) ? null : num;
}

export function compareAreasByCode(
  a: Pick<Area, 'code' | 'name'>,
  b: Pick<Area, 'code' | 'name'>,
): number {
  const kvA = extractKvNumber(a.code);
  const kvB = extractKvNumber(b.code);

  if (kvA !== null && kvB !== null) {
    if (kvA !== kvB) return kvA - kvB;
  } else if (kvA !== null) {
    return -1;
  } else if (kvB !== null) {
    return 1;
  }

  const codeCmp = a.code.localeCompare(b.code, 'vi', { numeric: true, sensitivity: 'base' });
  if (codeCmp !== 0) return codeCmp;
  return a.name.localeCompare(b.name, 'vi', { numeric: true, sensitivity: 'base' });
}

export function sortAreasByCode(areas: Area[]): Area[] {
  return [...areas].sort(compareAreasByCode);
}

