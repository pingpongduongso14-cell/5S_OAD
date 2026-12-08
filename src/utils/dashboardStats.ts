import type {
  Area,
  ChecklistItem,
  ComplianceStatus,
  FiveSState,
  Frequency,
} from '../types/fiveS';
import { hasAnyEvidencePhoto } from './evidenceLogic';
import {
  computeItemCompliance,
  createStorageKey,
  getComplianceStatus,
  getDaysInMonth,
  getWeekdayShort,
  isDayApplicable,
  parseMonthKey,
  roundRate,
} from './fiveSLogic';

export interface StatusDistributionBucket {
  status: ComplianceStatus;
  count: number;
  share: number; // 0..100 rounded to 1 decimal
}

export interface FrequencyStatRow {
  frequency: Frequency;
  itemCount: number;
  completed: number;
  totalApplicable: number;
  rate: number;
  status: ComplianceStatus;
}

export interface AreaVisualStat {
  area: Area;
  itemCount: number;
  completed: number;
  totalApplicable: number;
  missing: number;
  rate: number;
  status: ComplianceStatus;
  hasEvidence: boolean;
}

export interface ItemVisualStat {
  item: ChecklistItem;
  areaCode: string;
  areaName: string;
  completed: number;
  totalApplicable: number;
  missing: number;
  rate: number;
  status: ComplianceStatus;
}

export interface DailyExecutionPoint {
  day: number;
  weekday: string;
  applicable: number;
  completed: number;
  missing: number;
  rate: number;
  status: ComplianceStatus;
}

export interface DashboardVisualStats {
  monthKey: string;
  year: number;
  month: number;
  daysInMonth: number;
  scopeAreaCount: number;
  scopeItemCount: number;
  totalCompleted: number;
  totalApplicable: number;
  totalMissing: number;
  overallRate: number;
  overallStatus: ComplianceStatus;
  evidenceAreasCount: number;
  statusDistribution: StatusDistributionBucket[];
  frequencyBreakdown: FrequencyStatRow[];
  areaComparison: AreaVisualStat[];
  itemBreakdown: ItemVisualStat[];
  attentionItems: ItemVisualStat[];
  dailySeries: DailyExecutionPoint[];
  peakDay: DailyExecutionPoint | null;
  lowestApplicableDay: DailyExecutionPoint | null;
}

const STATUS_ORDER: ComplianceStatus[] = ['pass', 'warning', 'fail', 'pending'];
const FREQUENCY_ORDER: Frequency[] = ['daily', 'weekly', 'monthly'];

/**
 * Computes all visual analytics datasets for the Dashboard 5S status overview.
 * Respects optional areaFilter ('all' or areaId) and frequencyFilter ('all' or Frequency).
 */
export function computeDashboardVisualStats(
  state: FiveSState,
  monthKey: string,
  options?: {
    areaFilter?: 'all' | string;
    frequencyFilter?: 'all' | Frequency;
  },
): DashboardVisualStats {
  const areaFilter = options?.areaFilter ?? 'all';
  const frequencyFilter = options?.frequencyFilter ?? 'all';
  const { year, month } = parseMonthKey(monthKey);
  const daysInMonth = getDaysInMonth(year, month);

  const areaMap = new Map(state.areas.map((a) => [a.id, a]));
  const scopedAreas =
    areaFilter === 'all'
      ? state.areas
      : state.areas.filter((a) => a.id === areaFilter);

  const scopedAreaIdSet = new Set(scopedAreas.map((a) => a.id));

  const scopedItems = state.items.filter((item) => {
    if (!scopedAreaIdSet.has(item.areaId)) return false;
    if (frequencyFilter !== 'all' && item.frequency !== frequencyFilter) return false;
    return true;
  });

  // 1. Per-item evaluation
  const statusCounts: Record<ComplianceStatus, number> = {
    pass: 0,
    warning: 0,
    fail: 0,
    pending: 0,
  };

  const freqBuckets: Record<
    Frequency,
    { itemCount: number; completed: number; totalApplicable: number }
  > = {
    daily: { itemCount: 0, completed: 0, totalApplicable: 0 },
    weekly: { itemCount: 0, completed: 0, totalApplicable: 0 },
    monthly: { itemCount: 0, completed: 0, totalApplicable: 0 },
  };

  const areaBuckets = new Map<
    string,
    { itemCount: number; completed: number; totalApplicable: number }
  >();
  for (const area of scopedAreas) {
    areaBuckets.set(area.id, { itemCount: 0, completed: 0, totalApplicable: 0 });
  }

  let totalCompleted = 0;
  let totalApplicable = 0;
  const itemBreakdown: ItemVisualStat[] = [];

  for (const item of scopedItems) {
    const area = areaMap.get(item.areaId);
    const storageKey = createStorageKey(monthKey, item.areaId);
    const checksMap = state.checks[storageKey];
    const comp = computeItemCompliance(item, checksMap, year, month);

    statusCounts[comp.status] += 1;
    totalCompleted += comp.completed;
    totalApplicable += comp.totalApplicable;

    const fb = freqBuckets[item.frequency];
    fb.itemCount += 1;
    fb.completed += comp.completed;
    fb.totalApplicable += comp.totalApplicable;

    const ab = areaBuckets.get(item.areaId);
    if (ab) {
      ab.itemCount += 1;
      ab.completed += comp.completed;
      ab.totalApplicable += comp.totalApplicable;
    }

    itemBreakdown.push({
      item,
      areaCode: area?.code ?? '—',
      areaName: area?.name ?? 'Không xác định',
      completed: comp.completed,
      totalApplicable: comp.totalApplicable,
      missing: Math.max(0, comp.totalApplicable - comp.completed),
      rate: comp.rate,
      status: comp.status,
    });
  }

  // Sort items ascending by rate, then descending by missing turns so biggest gaps surface first
  itemBreakdown.sort((a, b) => {
    if (a.rate !== b.rate) return a.rate - b.rate;
    if (a.missing !== b.missing) return b.missing - a.missing;
    return a.item.equipment.localeCompare(b.item.equipment, 'vi');
  });

  const attentionItems = itemBreakdown.filter(
    (entry) => entry.status === 'fail' || entry.status === 'warning',
  );

  // 2. Status distribution
  const scopeItemCount = scopedItems.length;
  const statusDistribution: StatusDistributionBucket[] = STATUS_ORDER.map((status) => ({
    status,
    count: statusCounts[status],
    share: scopeItemCount > 0 ? roundRate(statusCounts[status], scopeItemCount) : 0,
  }));

  // 3. Frequency breakdown
  const frequencyBreakdown: FrequencyStatRow[] = FREQUENCY_ORDER.map((frequency) => {
    const b = freqBuckets[frequency];
    const rate = roundRate(b.completed, b.totalApplicable);
    return {
      frequency,
      itemCount: b.itemCount,
      completed: b.completed,
      totalApplicable: b.totalApplicable,
      rate,
      status: getComplianceStatus(rate, b.totalApplicable),
    };
  });

  // 4. Area comparison & evidence coverage
  let evidenceAreasCount = 0;
  const areaComparison: AreaVisualStat[] = scopedAreas.map((area) => {
    const b = areaBuckets.get(area.id) ?? { itemCount: 0, completed: 0, totalApplicable: 0 };
    const rate = roundRate(b.completed, b.totalApplicable);
    const ev = state.evidence[createStorageKey(monthKey, area.id)];
    const hasEvidence = hasAnyEvidencePhoto(ev);
    if (hasEvidence) evidenceAreasCount += 1;

    return {
      area,
      itemCount: b.itemCount,
      completed: b.completed,
      totalApplicable: b.totalApplicable,
      missing: Math.max(0, b.totalApplicable - b.completed),
      rate,
      status: getComplianceStatus(rate, b.totalApplicable),
      hasEvidence,
    };
  });

  // 5. Daily execution series across the month
  const dailySeries: DailyExecutionPoint[] = [];
  let peakDay: DailyExecutionPoint | null = null;
  let lowestApplicableDay: DailyExecutionPoint | null = null;

  for (let day = 1; day <= daysInMonth; day++) {
    const weekday = getWeekdayShort(year, month, day);
    let applicable = 0;
    let completed = 0;

    for (const item of scopedItems) {
      if (!isDayApplicable(item.frequency, year, month, day)) continue;
      applicable += 1;
      const storageKey = createStorageKey(monthKey, item.areaId);
      if (state.checks[storageKey]?.[item.id]?.[String(day)] === true) {
        completed += 1;
      }
    }

    const rate = roundRate(completed, applicable);
    const point: DailyExecutionPoint = {
      day,
      weekday,
      applicable,
      completed,
      missing: Math.max(0, applicable - completed),
      rate,
      status: getComplianceStatus(rate, applicable),
    };
    dailySeries.push(point);

    if (applicable > 0) {
      if (
        !peakDay ||
        point.rate > peakDay.rate ||
        (point.rate === peakDay.rate && point.completed > peakDay.completed)
      ) {
        peakDay = point;
      }
      if (
        !lowestApplicableDay ||
        point.rate < lowestApplicableDay.rate ||
        (point.rate === lowestApplicableDay.rate && point.missing > lowestApplicableDay.missing)
      ) {
        lowestApplicableDay = point;
      }
    }
  }

  const overallRate = roundRate(totalCompleted, totalApplicable);

  return {
    monthKey,
    year,
    month,
    daysInMonth,
    scopeAreaCount: scopedAreas.length,
    scopeItemCount,
    totalCompleted,
    totalApplicable,
    totalMissing: Math.max(0, totalApplicable - totalCompleted),
    overallRate,
    overallStatus: getComplianceStatus(overallRate, totalApplicable),
    evidenceAreasCount,
    statusDistribution,
    frequencyBreakdown,
    areaComparison,
    itemBreakdown,
    attentionItems,
    dailySeries,
    peakDay,
    lowestApplicableDay,
  };
}
