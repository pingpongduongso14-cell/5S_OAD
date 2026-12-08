import type {
  EvidenceCategoryId,
  EvidenceCategoryPhotos,
  EvidenceEntry,
  FiveSState,
} from '../types/fiveS';

export interface EvidenceCategoryMeta {
  id: EvidenceCategoryId;
  code: string;
  label: string;
  shortLabel: string;
  hint: string;
}

export const EVIDENCE_CATEGORIES: readonly EvidenceCategoryMeta[] = [
  {
    id: 'overview',
    code: '1',
    label: '1. Tổng quan khu vực phụ trách',
    shortLabel: 'Tổng quan khu vực',
    hint: 'Toàn cảnh khu vực được phân công trước và sau khi thực hiện 5S',
  },
  {
    id: 'equipment',
    code: '2',
    label: '2. Thiết bị / Dụng cụ',
    shortLabel: 'Thiết bị / Dụng cụ',
    hint: 'Máy móc, thiết bị phân tích, dụng cụ thao tác, giá treo / bảng định vị dụng cụ...',
  },
  {
    id: 'infrastructure',
    code: '3',
    label: '3. Cơ sở hạ tầng',
    shortLabel: 'Cơ sở hạ tầng',
    hint: 'Sàn, cửa ra vào, kính, bàn làm việc, bệ thí nghiệm, vạch sơn phân luồng...',
  },
] as const;

export const EVIDENCE_CATEGORY_IDS: readonly EvidenceCategoryId[] = [
  'overview',
  'equipment',
  'infrastructure',
] as const;

export function createEmptyCategoryPhotos(): EvidenceCategoryPhotos {
  return {
    beforeImage: '',
    afterImage: '',
    beforeCaption: '',
    afterCaption: '',
  };
}

function cleanString(val: unknown, maxLen?: number): string {
  const s = typeof val === 'string' ? val : '';
  return maxLen !== undefined ? s.slice(0, maxLen) : s;
}

/**
 * Normalizes any EvidenceEntry (including legacy entries without `categories`)
 * into a complete 3-category map (`overview`, `equipment`, `infrastructure`).
 */
export function normalizeEvidenceCategories(
  entry?: Partial<EvidenceEntry> | null,
): Record<EvidenceCategoryId, EvidenceCategoryPhotos> {
  const rawCats = entry?.categories;
  const rawOverview = rawCats?.overview;
  const rawEquipment = rawCats?.equipment;
  const rawInfrastructure = rawCats?.infrastructure;

  return {
    overview: {
      beforeImage: cleanString(rawOverview?.beforeImage) || cleanString(entry?.beforeImage),
      afterImage: cleanString(rawOverview?.afterImage) || cleanString(entry?.afterImage),
      beforeCaption: cleanString(rawOverview?.beforeCaption) || cleanString(entry?.beforeCaption),
      afterCaption: cleanString(rawOverview?.afterCaption) || cleanString(entry?.afterCaption),
    },
    equipment: {
      beforeImage: cleanString(rawEquipment?.beforeImage),
      afterImage: cleanString(rawEquipment?.afterImage),
      beforeCaption: cleanString(rawEquipment?.beforeCaption),
      afterCaption: cleanString(rawEquipment?.afterCaption),
    },
    infrastructure: {
      beforeImage: cleanString(rawInfrastructure?.beforeImage),
      afterImage: cleanString(rawInfrastructure?.afterImage),
      beforeCaption: cleanString(rawInfrastructure?.beforeCaption),
      afterCaption: cleanString(rawInfrastructure?.afterCaption),
    },
  };
}

/**
 * Builds an EvidenceEntry keeping legacy top-level fields synced with `overview`
 * so legacy callers and charts continue to operate seamlessly.
 */
export function buildEvidenceEntry(params: {
  id: string;
  monthKey: string;
  areaId: string;
  categories: Record<EvidenceCategoryId, EvidenceCategoryPhotos>;
  confirmer?: string;
  capturedAt?: string;
  notes?: string;
}): EvidenceEntry {
  const overview = params.categories.overview ?? createEmptyCategoryPhotos();
  return {
    id: params.id,
    monthKey: params.monthKey,
    areaId: params.areaId,
    beforeImage: overview.beforeImage,
    afterImage: overview.afterImage,
    beforeCaption: overview.beforeCaption,
    afterCaption: overview.afterCaption,
    categories: {
      overview: { ...overview },
      equipment: { ...(params.categories.equipment ?? createEmptyCategoryPhotos()) },
      infrastructure: { ...(params.categories.infrastructure ?? createEmptyCategoryPhotos()) },
    },
    confirmer: (params.confirmer ?? '').trim(),
    capturedAt: (params.capturedAt ?? '').trim(),
    notes: (params.notes ?? '').trim(),
  };
}

export function hasCategoryPhotos(photos?: Partial<EvidenceCategoryPhotos> | null): boolean {
  if (!photos) return false;
  return Boolean(photos.beforeImage || photos.afterImage);
}

export function hasCategoryContent(photos?: Partial<EvidenceCategoryPhotos> | null): boolean {
  if (!photos) return false;
  return Boolean(
    photos.beforeImage || photos.afterImage || photos.beforeCaption || photos.afterCaption,
  );
}

export function hasAnyEvidencePhoto(entry?: Partial<EvidenceEntry> | null): boolean {
  if (!entry) return false;
  const cats = normalizeEvidenceCategories(entry);
  return EVIDENCE_CATEGORY_IDS.some((catId) => hasCategoryPhotos(cats[catId]));
}

export function hasAnyEvidenceDisplayableContent(
  entry?: Partial<EvidenceEntry> | null,
  includeEvaluation = false,
): boolean {
  if (!entry) return false;
  const cats = normalizeEvidenceCategories(entry);
  if (EVIDENCE_CATEGORY_IDS.some((catId) => hasCategoryContent(cats[catId]))) {
    return true;
  }
  if (entry.capturedAt) return true;
  if (includeEvaluation && (entry.confirmer || entry.notes)) return true;
  return false;
}

export function countEvidencePhotos(entry?: Partial<EvidenceEntry> | null): {
  uploadedSlots: number;
  totalSlots: number;
  completedPairs: number;
  totalPairs: number;
  perCategory: Record<
    EvidenceCategoryId,
    { hasBefore: boolean; hasAfter: boolean; count: number }
  >;
} {
  const cats = normalizeEvidenceCategories(entry);
  let uploadedSlots = 0;
  let completedPairs = 0;

  const makeStat = (catId: EvidenceCategoryId) => {
    const hasBefore = Boolean(cats[catId].beforeImage);
    const hasAfter = Boolean(cats[catId].afterImage);
    const count = (hasBefore ? 1 : 0) + (hasAfter ? 1 : 0);
    uploadedSlots += count;
    if (hasBefore && hasAfter) completedPairs += 1;
    return { hasBefore, hasAfter, count };
  };

  return {
    perCategory: {
      overview: makeStat('overview'),
      equipment: makeStat('equipment'),
      infrastructure: makeStat('infrastructure'),
    },
    uploadedSlots,
    totalSlots: 6,
    completedPairs,
    totalPairs: 3,
  };
}

/**
 * Removes Supervisor/Admin-only Trưởng Labo confirmation and evaluation notes
 * from an EvidenceEntry (used when exposing workspace state to non-Admin/non-Supervisor users
 * or writing shared monthly records).
 */
export function stripEvidenceEvaluationFields(entry: EvidenceEntry): EvidenceEntry {
  return {
    ...entry,
    categories: normalizeEvidenceCategories(entry),
    confirmer: '',
    notes: '',
  };
}

/**
 * Returns a copy of FiveSState with all Trưởng Labo confirmation and evaluation notes removed.
 */
export function stripStateEvidenceEvaluation(state: FiveSState): FiveSState {
  const strippedEvidence: Record<string, EvidenceEntry> = {};
  for (const [key, entry] of Object.entries(state.evidence ?? {})) {
    strippedEvidence[key] = stripEvidenceEvaluationFields(entry);
  }
  return {
    ...state,
    evidence: strippedEvidence,
  };
}

export function sanitizeEvidenceEntry(raw: unknown, fallbackKey?: string): EvidenceEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<EvidenceEntry>;
  const id = cleanString(obj.id) || cleanString(fallbackKey);
  if (!id) return null;
  const parts = id.split('::');
  const monthKey = cleanString(obj.monthKey) || parts[0] || '';
  const areaId = cleanString(obj.areaId) || parts[1] || '';
  const categories = normalizeEvidenceCategories(obj);

  return buildEvidenceEntry({
    id,
    monthKey,
    areaId,
    categories,
    confirmer: cleanString(obj.confirmer, 120),
    capturedAt: cleanString(obj.capturedAt, 30),
    notes: cleanString(obj.notes, 500),
  });
}
