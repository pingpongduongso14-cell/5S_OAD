import type {
  Area,
  AreaChecksMap,
  ChecklistItem,
  FiveSState,
  Frequency,
} from '../types/fiveS';
import { EVIDENCE_CATEGORIES, normalizeEvidenceCategories } from './evidenceLogic';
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
  parseAreaChecksJson,
  parseMonthKey,
  serializeAreaChecksJson,
  sortAreasByCode,
} from './fiveSLogic';

export const SHEET_TABS = {
  BHVS: 'BHVS 002/1',
  DATA: 'DATA',
  ARCHIVE: 'LƯU TRỮ 5S',
  EVIDENCE: 'MINH CHỨNG 5S',
} as const;

/**
 * Extracts a Google Spreadsheet ID from either a full Google Sheets URL or a raw ID.
 * Returns null if the input does not match a valid Spreadsheet ID format.
 */
export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]{15,})/);
  if (urlMatch?.[1]) {
    return urlMatch[1];
  }

  // Raw ID check: Google Spreadsheet IDs are alphanumeric + '-' + '_', typically 20-60 chars
  if (/^[a-zA-Z0-9-_]{15,120}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}

export function normalizeFrequencyLabel(raw: string): Frequency {
  const clean = raw.trim().toLowerCase();
  if (clean === 'weekly' || clean.includes('tuần') || clean.includes('tuan') || clean === 't6') {
    return 'weekly';
  }
  if (clean === 'monthly' || clean.includes('tháng') || clean.includes('thang')) {
    return 'monthly';
  }
  return 'daily';
}

/**
 * Builds rows for the DATA tab preserving the 5S structure:
 * Mã khu vực | Tên khu vực | Bộ phận | Phụ trách | ID Hạng mục | Định kỳ | Vị trí / Thiết bị | Người thực hiện
 */
export function buildDataSheetRows(state: FiveSState): string[][] {
  const header = [
    'Mã khu vực',
    'Tên khu vực',
    'Bộ phận',
    'Phụ trách khu vực',
    'ID Hạng mục',
    'Định kỳ',
    'Vị trí / Thiết bị',
    'Người thực hiện',
  ];

  const areaById = new Map(state.areas.map((a) => [a.id, a]));
  const rows: string[][] = [header];

  // Emit all items grouped by area
  const emittedAreaIds = new Set<string>();
  for (const area of state.areas) {
    const areaItems = state.items.filter((i) => i.areaId === area.id);
    if (areaItems.length === 0) {
      rows.push([area.code, area.name, area.department, area.supervisor, '', '', '', '']);
      emittedAreaIds.add(area.id);
      continue;
    }
    for (const item of areaItems) {
      rows.push([
        area.code,
        area.name,
        area.department,
        area.supervisor,
        item.id,
        FREQUENCY_LABELS[item.frequency],
        item.equipment,
        item.assignee,
      ]);
      emittedAreaIds.add(area.id);
    }
  }

  // Include any orphaned items defensively
  for (const item of state.items) {
    if (!areaById.has(item.areaId)) {
      rows.push([
        'KV-00',
        item.areaId,
        'Chưa phân loại',
        '',
        item.id,
        FREQUENCY_LABELS[item.frequency],
        item.equipment,
        item.assignee,
      ]);
    }
  }

  return rows;
}

/**
 * Parses rows from a Google Sheets DATA tab back into Area[] and ChecklistItem[].
 * Supports both our 8-column structured export and simpler 3-to-5-column DATA sheets.
 */
export function parseDataSheetRows(rows: string[][]): {
  areas: Area[];
  items: ChecklistItem[];
} {
  if (!rows || rows.length <= 1) {
    return { areas: [], items: [] };
  }

  const areasMap = new Map<string, Area>();
  const usedAreaIds = new Set<string>();
  const usedItemIds = new Set<string>();
  const items: ChecklistItem[] = [];

  const ensureUniqueId = (base: string, used: Set<string>): string => {
    let candidate = base;
    let suffix = 2;
    while (used.has(candidate)) {
      candidate = `${base}-${suffix}`;
      suffix += 1;
    }
    used.add(candidate);
    return candidate;
  };

  const HEADER_ITEM_IDS = new Set(['định kỳ', 'dinh ky', 'id hạng mục', 'stt']);

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r] ?? [];
    const code = String(row[0] ?? '').trim();
    const areaName = String(row[1] ?? '').trim();
    const department = String(row[2] ?? '').trim() || 'Chung';
    const supervisor = String(row[3] ?? '').trim() || 'Chưa phân công';
    const rawItemId = String(row[4] ?? '').trim();
    const rawFreq = String(row[5] ?? '').trim();
    const equipment = String(row[6] ?? '').trim();
    const assignee = String(row[7] ?? '').trim();

    if (!code && !areaName && !equipment) continue;
    if (
      code.toLowerCase() === 'mã khu vực' ||
      equipment.toLowerCase() === 'vị trí / thiết bị'
    ) {
      continue;
    }

    const areaKey = (code || areaName).toLowerCase();
    let area = areasMap.get(areaKey);
    if (!area) {
      const slug = areaKey.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `area-${r}`;
      const uniqueAreaId = ensureUniqueId(`area-${slug}`, usedAreaIds);
      area = {
        id: uniqueAreaId,
        code: code || `KV-${String(areasMap.size + 1).padStart(2, '0')}`,
        name: areaName || code || `Khu vực ${areasMap.size + 1}`,
        department,
        supervisor,
      };
      areasMap.set(areaKey, area);
    }

    if (equipment) {
      const baseItemId =
        rawItemId && !HEADER_ITEM_IDS.has(rawItemId.toLowerCase())
          ? rawItemId
          : `item-${area.id}-${items.length + 1}`;
      const uniqueItemId = ensureUniqueId(baseItemId, usedItemIds);
      items.push({
        id: uniqueItemId,
        areaId: area.id,
        frequency: normalizeFrequencyLabel(rawFreq),
        equipment,
        assignee: assignee || area.supervisor,
      });
    }
  }

  return {
    areas: sortAreasByCode(Array.from(areasMap.values())),
    items,
  };
}

/**
 * Builds rows for the LƯU TRỮ 5S tab storing serialized JSON per (monthKey, areaId).
 */
export function buildArchiveSheetRows(state: FiveSState): string[][] {
  const header = [
    'Khóa lưu trữ',
    'Tháng/Năm',
    'ID Khu vực',
    'Mã khu vực',
    'Tên khu vực',
    'Chuỗi JSON (D9:AD46)',
    'Cập nhật lúc',
  ];

  const areaById = new Map(state.areas.map((a) => [a.id, a]));
  const rows: string[][] = [header];

  const storageKeys = Object.keys(state.checks).sort();
  for (const key of storageKeys) {
    const [monthKey, areaId] = key.split('::');
    if (!monthKey || !areaId) continue;
    const area = areaById.get(areaId);
    const jsonPayload = serializeAreaChecksJson(areaId, monthKey, state.checks[key]);
    const updatedAt = state.archiveMeta[key]?.updatedAt ?? new Date().toISOString();

    rows.push([
      key,
      monthKey,
      areaId,
      area?.code ?? '',
      area?.name ?? '',
      jsonPayload,
      updatedAt,
    ]);
  }

  return rows;
}

/**
 * Parses rows from the LƯU TRỮ 5S sheet back into checks and archiveMeta maps.
 */
export function parseArchiveSheetRows(rows: string[][]): {
  checks: Record<string, AreaChecksMap>;
  archiveMeta: Record<string, { updatedAt: string }>;
} {
  const checks: Record<string, AreaChecksMap> = {};
  const archiveMeta: Record<string, { updatedAt: string }> = {};

  if (!rows || rows.length <= 1) {
    return { checks, archiveMeta };
  }

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r] ?? [];
    const storageKey = String(row[0] ?? '').trim();
    const jsonStr = String(row[5] ?? '').trim();
    const updatedAt = String(row[6] ?? '').trim();

    if (!storageKey || !jsonStr) continue;
    const parsed = parseAreaChecksJson(jsonStr);
    if (parsed.valid) {
      checks[storageKey] = parsed.checksMap;
      archiveMeta[storageKey] = {
        updatedAt: updatedAt || new Date().toISOString(),
      };
    }
  }

  return { checks, archiveMeta };
}

/**
 * Builds rows for the MINH CHỨNG 5S metadata tab.
 * Note: Full base64 images can exceed Google Sheets 50,000 char cell limits,
 * so captions, confirmer, date, and notes are synced cleanly while photos stay in app storage.
 */
export function buildEvidenceSheetRows(
  state: FiveSState,
  includeEvaluation = true,
): string[][] {
  const header = [
    'Khóa',
    'Tháng/Năm',
    'Mã khu vực',
    'Tên khu vực',
    'Ngày ghi nhận',
    '1. Tổng quan KV (Trước 5S)',
    '1. Tổng quan KV (Sau 5S)',
    '2. Thiết bị/Dụng cụ (Trước 5S)',
    '2. Thiết bị/Dụng cụ (Sau 5S)',
    '3. Cơ sở hạ tầng (Trước 5S)',
    '3. Cơ sở hạ tầng (Sau 5S)',
    ...(includeEvaluation ? ['Trưởng Labo xác nhận', 'Ghi chú đánh giá'] : []),
  ];

  const areaById = new Map(state.areas.map((a) => [a.id, a]));
  const rows: string[][] = [header];

  for (const [key, ev] of Object.entries(state.evidence)) {
    const area = areaById.get(ev.areaId);
    const cats = normalizeEvidenceCategories(ev);
    rows.push([
      key,
      ev.monthKey,
      area?.code ?? '',
      area?.name ?? '',
      ev.capturedAt,
      cats.overview.beforeCaption,
      cats.overview.afterCaption,
      cats.equipment.beforeCaption,
      cats.equipment.afterCaption,
      cats.infrastructure.beforeCaption,
      cats.infrastructure.afterCaption,
      ...(includeEvaluation ? [ev.confirmer, ev.notes] : []),
    ]);
  }

  return rows;
}

/**
 * Builds the official BHVS 002/1 report matrix for a specific (monthKey, areaId)
 * ready to write to the BHVS 002/1 tab in Google Sheets.
 */
export function buildBhvsReportRows(
  state: FiveSState,
  monthKey: string,
  areaId: string,
  includeEvaluation = true,
): string[][] {
  const { year, month } = parseMonthKey(monthKey);
  const daysInMonth = getDaysInMonth(year, month);
  const area = state.areas.find((a) => a.id === areaId) ?? state.areas[0];
  if (!area) return [['Chưa có khu vực']];

  const storageKey = createStorageKey(monthKey, area.id);
  const areaItems = state.items.filter((i) => i.areaId === area.id);
  const checksMap = state.checks[storageKey];
  const areaComp = computeAreaCompliance(areaItems, checksMap, year, month);
  const personnel = state.personnel[storageKey] ?? {
    teamLeader: area.supervisor,
    inspector: '',
    approver: '',
  };
  const evidence = state.evidence[storageKey];

  const rows: string[][] = [
    ['PHIẾU THEO DÕI VỆ SINH 5S (BIỂU MẪU BHVS 002/1)'],
    [
      'Tổ trưởng / Phụ trách:',
      personnel.teamLeader,
      '',
      'Tỷ lệ tuân thủ:',
      `${areaComp.rate.toFixed(1)}%`,
      'Trạng thái:',
      STATUS_LABELS[areaComp.status],
    ],
    [
      'Người kiểm tra:',
      personnel.inspector,
      '',
      'Hoàn thành / Áp dụng:',
      `${areaComp.completed}/${areaComp.totalApplicable}`,
    ],
    ['Tháng / Năm (C4):', formatMonthLabel(monthKey), '', 'Người phê duyệt:', personnel.approver],
    [],
    ['Khu vực kiểm tra (C6):', `${area.code} — ${area.name}`, '', 'Bộ phận:', area.department],
    [],
  ];

  // Header row (Row 8)
  const dayHeaders: string[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    dayHeaders.push(`${d} (${getWeekdayShort(year, month, d)})`);
  }
  rows.push([
    'STT',
    'Định kỳ',
    'Vị trí / Thiết bị',
    'Người thực hiện',
    ...dayHeaders,
    'Tỷ lệ (AE)',
    'Trạng thái (AF)',
  ]);

  // Checklist rows (Row 9+)
  areaItems.forEach((item, idx) => {
    const itemComp = computeItemCompliance(item, checksMap, year, month);
    const dayCells: string[] = [];
    for (let d = 1; d <= daysInMonth; d++) {
      if (!isDayApplicable(item.frequency, year, month, d)) {
        dayCells.push('-');
      } else {
        dayCells.push(checksMap?.[item.id]?.[String(d)] === true ? '☑' : '☐');
      }
    }
    rows.push([
      String(idx + 1),
      FREQUENCY_LABELS[item.frequency],
      item.equipment,
      item.assignee,
      ...dayCells,
      `${itemComp.rate.toFixed(1)}%`,
      STATUS_LABELS[itemComp.status],
    ]);
  });

  rows.push([]);
  rows.push([
    'MINH CHỨNG 5S (B48:AF54)',
    'Ngày ghi nhận:',
    evidence?.capturedAt ?? '-',
    ...(includeEvaluation
      ? ['Xác nhận Trưởng Labo:', evidence?.confirmer || 'Chưa cập nhật']
      : []),
  ]);
  if (evidence) {
    const cats = normalizeEvidenceCategories(evidence);
    for (const cat of EVIDENCE_CATEGORIES) {
      const catPhotos = cats[cat.id];
      rows.push([
        cat.label,
        'Trước 5S:',
        catPhotos.beforeCaption,
        'Sau 5S:',
        catPhotos.afterCaption,
      ]);
    }
    if (includeEvaluation && evidence.notes) {
      rows.push(['Ghi chú đánh giá:', evidence.notes]);
    }
  }

  return rows;
}
