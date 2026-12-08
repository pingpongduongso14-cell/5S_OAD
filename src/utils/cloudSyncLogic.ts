import type {
  Area,
  AreaChecksMap,
  ChecklistItem,
  EvidenceCategoryId,
  EvidenceCategoryPhotoDoc,
  EvidenceEntry,
  EvidenceReviewEntry,
  FiveSState,
  Frequency,
  PersonnelMeta,
} from '../types/fiveS';
import {
  EVIDENCE_CATEGORY_IDS,
  buildEvidenceEntry,
  createEmptyCategoryPhotos,
  normalizeEvidenceCategories,
} from './evidenceLogic';
import { createStorageKey, sortAreasByCode } from './fiveSLogic';

export const APP_PACKAGE_NAME = '5S_OAD';

export const PUBLISHED_APP_URL =
  'https://ais-pre-jw7y2exyz3jxfjgqhqsiwg-825476165305.asia-northeast1.run.app';

export const MAX_CLOUD_EVIDENCE_IMAGE_LENGTH = 180_000;

const MONTH_KEY_PATTERN = /^[0-9]{4}-[0-9]{2}$/;
const VALID_FREQUENCIES: readonly Frequency[] = ['daily', 'weekly', 'monthly'];
const VALID_CATEGORY_IDS: readonly EvidenceCategoryId[] = EVIDENCE_CATEGORY_IDS;

export interface CloudAreaPayload {
  code: string;
  name: string;
  department: string;
  supervisor: string;
}

export interface CloudItemPayload {
  areaId: string;
  frequency: Frequency;
  equipment: string;
  assignee: string;
}

export interface CloudPersonnelPayload {
  teamLeader: string;
  inspector: string;
  approver: string;
}

export interface CloudEvidenceMetaPayload {
  beforeCaption: string;
  afterCaption: string;
  equipmentBeforeCaption: string;
  equipmentAfterCaption: string;
  infraBeforeCaption: string;
  infraAfterCaption: string;
  confirmer: string;
  capturedAt: string;
  notes: string;
}

export interface CloudEvidenceReviewPayload {
  monthKey: string;
  areaId: string;
  confirmer: string;
  notes: string;
}

export interface CloudEvidencePhotoPayload {
  monthKey: string;
  areaId: string;
  categoryId: EvidenceCategoryId;
  beforeImage: string;
  afterImage: string;
}

export interface CloudMonthlyRecordPayload {
  monthKey: string;
  areaId: string;
  checks: AreaChecksMap;
  personnel: CloudPersonnelPayload;
  evidenceMeta: CloudEvidenceMetaPayload;
}

export interface CloudWorkspaceDocuments {
  areas: Record<string, CloudAreaPayload>;
  items: Record<string, CloudItemPayload>;
  records: Record<string, CloudMonthlyRecordPayload & { updatedAtIso: string }>;
}

export interface CloudBackupSnapshot {
  id: string;
  label: string;
  monthKey: string;
  areaCount: number;
  itemCount: number;
  recordCount: number;
  areas: Record<string, CloudAreaPayload>;
  items: Record<string, CloudItemPayload>;
  records: Record<string, CloudMonthlyRecordPayload & { updatedAtIso: string }>;
  createdBy: string;
  createdByName: string;
  createdAt?: string;
}

export function resolveShareableAppUrl(
  currentOrigin?: string,
  currentPathname?: string,
): string {
  const origin = (currentOrigin ?? '').trim().replace(/\/+$/, '');
  if (
    !origin ||
    origin.includes('localhost') ||
    origin.includes('127.0.0.1') ||
    origin.includes('ais-dev-')
  ) {
    return PUBLISHED_APP_URL;
  }
  const cleanPath = (currentPathname ?? '')
    .trim()
    .replace(/\/index\.html$/i, '')
    .replace(/\/+$/, '');
  return cleanPath && cleanPath !== '/' ? `${origin}${cleanPath}` : origin;
}

export function resolvePackagedShareUrl(
  currentOrigin?: string,
  packageName = APP_PACKAGE_NAME,
  currentPathname?: string,
): string {
  const base = resolveShareableAppUrl(currentOrigin, currentPathname);
  const safePkg = packageName.trim().replace(/[^a-zA-Z0-9_-]/g, '') || APP_PACKAGE_NAME;
  return `${base}/?app=${encodeURIComponent(safePkg)}`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildShortcutHtmlContent(
  shareUrl: string,
  packageName = APP_PACKAGE_NAME,
): string {
  const normalizedUrl = /^https?:\/\//i.test(shareUrl.trim())
    ? shareUrl.trim()
    : resolvePackagedShareUrl();
  const safeName = escapeHtml(packageName.trim() || APP_PACKAGE_NAME);
  const safeHref = escapeHtml(normalizedUrl);
  const safeJsonUrl = JSON.stringify(normalizedUrl);

  return `<!doctype html>
<html lang="vi">
  <head>
    <meta charset="UTF-8" />
    <meta http-equiv="refresh" content="0; url=${safeHref}" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeName}</title>
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; background: #f8fafc; color: #0f172a; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 24px; }
      .card { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 28px; max-width: 440px; width: 100%; text-align: center; }
      h1 { margin: 0 0 8px; font-size: 20px; color: #0f172a; }
      p { margin: 0 0 20px; font-size: 13px; color: #475569; line-height: 1.5; }
      a { display: inline-block; background: #0f766e; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 14px; padding: 10px 18px; border-radius: 8px; }
      a:hover { background: #115e59; }
    </style>
    <script>window.location.replace(${safeJsonUrl});</script>
  </head>
  <body>
    <div class="card">
      <h1>${safeName}</h1>
      <p>Đang mở ứng dụng dùng chung <strong>${safeName}</strong> (Theo dõi vệ sinh 5S — BHVS 002/1)...</p>
      <a href="${safeHref}">Mở ứng dụng ${safeName}</a>
    </div>
  </body>
</html>
`;
}

export function sanitizeDocId(raw: string, fallbackPrefix = 'doc'): string {
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 100);
  return cleaned.length > 0 ? cleaned : `${fallbackPrefix}_1`;
}

export function toFirestoreRecordId(monthKey: string, areaId: string): string | null {
  const mk = monthKey.trim();
  if (!MONTH_KEY_PATTERN.test(mk)) return null;
  const safeAreaId = sanitizeDocId(areaId, 'area');
  const candidate = `${mk}__${safeAreaId}`;
  return candidate.length <= 128 ? candidate : candidate.slice(0, 128);
}

export function fromFirestoreRecordId(
  recordId: string,
): { monthKey: string; areaId: string } | null {
  const match = /^([0-9]{4}-[0-9]{2})__([a-zA-Z0-9_-]+)$/.exec(recordId.trim());
  if (!match) return null;
  return { monthKey: match[1], areaId: match[2] };
}

export function toFirestoreEvidencePhotoId(
  monthKey: string,
  areaId: string,
  categoryId: EvidenceCategoryId,
): string | null {
  const mk = monthKey.trim();
  if (!MONTH_KEY_PATTERN.test(mk) || !VALID_CATEGORY_IDS.includes(categoryId)) return null;
  const safeAreaId = sanitizeDocId(areaId, 'area').slice(0, 96);
  const candidate = `${mk}__${safeAreaId}__${categoryId}`;
  return candidate.length <= 128 ? candidate : null;
}

export function fromFirestoreEvidencePhotoId(
  photoDocId: string,
): { monthKey: string; areaId: string; categoryId: EvidenceCategoryId } | null {
  const match =
    /^([0-9]{4}-[0-9]{2})__([a-zA-Z0-9_-]+)__(overview|equipment|infrastructure)$/.exec(
      photoDocId.trim(),
    );
  if (!match) return null;
  return {
    monthKey: match[1],
    areaId: match[2],
    categoryId: match[3] as EvidenceCategoryId,
  };
}

function clampString(value: unknown, maxLen: number): string {
  return String(value ?? '').trim().slice(0, maxLen);
}

export function sanitizeAreaPayload(area: Area): CloudAreaPayload {
  return {
    code: clampString(area.code || area.id, 30) || 'KV-01',
    name: clampString(area.name || area.code || area.id, 150) || 'Khu vực 5S',
    department: clampString(area.department, 100),
    supervisor: clampString(area.supervisor, 100),
  };
}

export function sanitizeItemPayload(item: ChecklistItem, safeAreaId?: string): CloudItemPayload {
  const freq: Frequency = VALID_FREQUENCIES.includes(item.frequency) ? item.frequency : 'daily';
  return {
    areaId: sanitizeDocId(safeAreaId ?? item.areaId, 'area'),
    frequency: freq,
    equipment: clampString(item.equipment || item.id, 250) || 'Hạng mục 5S',
    assignee: clampString(item.assignee, 100),
  };
}

export function sanitizePersonnelPayload(personnel?: Partial<PersonnelMeta>): CloudPersonnelPayload {
  return {
    teamLeader: clampString(personnel?.teamLeader, 120),
    inspector: clampString(personnel?.inspector, 120),
    approver: clampString(personnel?.approver, 120),
  };
}

export function sanitizeEvidenceMetaPayload(
  evidence?: Partial<EvidenceEntry>,
): CloudEvidenceMetaPayload {
  const cats = normalizeEvidenceCategories(evidence);
  return {
    beforeCaption: clampString(cats.overview.beforeCaption, 300),
    afterCaption: clampString(cats.overview.afterCaption, 300),
    equipmentBeforeCaption: clampString(cats.equipment.beforeCaption, 300),
    equipmentAfterCaption: clampString(cats.equipment.afterCaption, 300),
    infraBeforeCaption: clampString(cats.infrastructure.beforeCaption, 300),
    infraAfterCaption: clampString(cats.infrastructure.afterCaption, 300),
    // Strictly keep Trưởng Labo evaluation fields empty in shared monthly records/backups;
    // real values live in Admin/Supervisor-only /fiveSEvidenceReviews collection.
    confirmer: '',
    capturedAt: clampString(evidence?.capturedAt, 30),
    notes: '',
  };
}

export function sanitizeEvidenceReviewPayload(
  monthKey: string,
  areaId: string,
  confirmer: unknown,
  notes: unknown,
): CloudEvidenceReviewPayload {
  return {
    monthKey: MONTH_KEY_PATTERN.test(monthKey.trim()) ? monthKey.trim() : '2026-12',
    areaId: sanitizeDocId(areaId, 'area'),
    confirmer: clampString(confirmer, 120),
    notes: clampString(notes, 500),
  };
}

export function extractEvidenceReviewPayloads(
  state: FiveSState,
): Record<string, CloudEvidenceReviewPayload> {
  const result: Record<string, CloudEvidenceReviewPayload> = {};
  for (const [storageKey, ev] of Object.entries(state.evidence ?? {})) {
    const sepIdx = storageKey.indexOf('::');
    const monthKey = ev.monthKey || (sepIdx >= 0 ? storageKey.slice(0, sepIdx) : '');
    const areaId = ev.areaId || (sepIdx >= 0 ? storageKey.slice(sepIdx + 2) : '');
    const recordId = toFirestoreRecordId(monthKey, areaId);
    if (!recordId) continue;
    const clean = sanitizeEvidenceReviewPayload(monthKey, areaId, ev.confirmer, ev.notes);
    if (clean.confirmer || clean.notes) {
      result[recordId] = clean;
    }
  }
  return result;
}

export function sanitizeEvidenceImageValue(val: unknown): string {
  if (typeof val !== 'string') return '';
  const cleaned = val.trim().replace(/[\r\n]/g, '');
  if (!cleaned.startsWith('data:image/')) return '';
  if (cleaned.length > MAX_CLOUD_EVIDENCE_IMAGE_LENGTH) return '';
  return cleaned;
}

export function sanitizeEvidencePhotoPayload(
  monthKey: string,
  areaId: string,
  categoryId: EvidenceCategoryId,
  beforeImage: unknown,
  afterImage: unknown,
): CloudEvidencePhotoPayload {
  return {
    monthKey: MONTH_KEY_PATTERN.test(monthKey.trim()) ? monthKey.trim() : '2026-12',
    areaId: sanitizeDocId(areaId, 'area'),
    categoryId: VALID_CATEGORY_IDS.includes(categoryId) ? categoryId : 'overview',
    beforeImage: sanitizeEvidenceImageValue(beforeImage),
    afterImage: sanitizeEvidenceImageValue(afterImage),
  };
}

export function extractEvidencePhotoPayloads(
  state: FiveSState,
): Record<string, CloudEvidencePhotoPayload> {
  const result: Record<string, CloudEvidencePhotoPayload> = {};
  for (const [storageKey, ev] of Object.entries(state.evidence ?? {})) {
    const sepIdx = storageKey.indexOf('::');
    const monthKey = (ev.monthKey || (sepIdx >= 0 ? storageKey.slice(0, sepIdx) : '')).trim();
    const areaId = (ev.areaId || (sepIdx >= 0 ? storageKey.slice(sepIdx + 2) : '')).trim();
    if (!MONTH_KEY_PATTERN.test(monthKey) || !areaId) continue;

    const cats = normalizeEvidenceCategories(ev);
    for (const catId of VALID_CATEGORY_IDS) {
      const docId = toFirestoreEvidencePhotoId(monthKey, areaId, catId);
      if (!docId) continue;
      const clean = sanitizeEvidencePhotoPayload(
        monthKey,
        areaId,
        catId,
        cats[catId].beforeImage,
        cats[catId].afterImage,
      );
      if (clean.beforeImage || clean.afterImage) {
        result[docId] = clean;
      }
    }
  }
  return result;
}

export function sanitizeChecksMap(
  checks?: AreaChecksMap,
  itemIdRemap?: Map<string, string>,
): AreaChecksMap {
  if (!checks || typeof checks !== 'object') return {};
  const result: AreaChecksMap = {};
  let itemCount = 0;
  for (const [rawItemId, dayMap] of Object.entries(checks)) {
    if (itemCount >= 200) break;
    if (!dayMap || typeof dayMap !== 'object') continue;
    const mappedItemId = itemIdRemap?.get(rawItemId) ?? sanitizeDocId(rawItemId, 'item');
    const cleanDays: Record<string, boolean> = {};
    for (const [dayKey, checked] of Object.entries(dayMap)) {
      if (/^[0-9]{1,2}$/.test(dayKey) && checked === true) {
        cleanDays[dayKey] = true;
      }
    }
    if (Object.keys(cleanDays).length > 0) {
      result[mappedItemId] = cleanDays;
      itemCount += 1;
    }
  }
  return result;
}

export function stateToCloudDocuments(state: FiveSState): CloudWorkspaceDocuments {
  const areas: Record<string, CloudAreaPayload> = {};
  const areaIdRemap = new Map<string, string>();
  const usedAreaIds = new Set<string>();

  for (const area of state.areas.slice(0, 200)) {
    let safeId = sanitizeDocId(area.id, 'area');
    let suffix = 2;
    while (usedAreaIds.has(safeId)) {
      safeId = `${sanitizeDocId(area.id, 'area').slice(0, 90)}_${suffix}`;
      suffix += 1;
    }
    usedAreaIds.add(safeId);
    areaIdRemap.set(area.id, safeId);
    areas[safeId] = sanitizeAreaPayload(area);
  }

  const items: Record<string, CloudItemPayload> = {};
  const itemIdRemap = new Map<string, string>();
  const usedItemIds = new Set<string>();

  for (const item of state.items.slice(0, 1000)) {
    const mappedAreaId = areaIdRemap.get(item.areaId);
    if (!mappedAreaId) continue; // Prevent orphaned items
    let safeId = sanitizeDocId(item.id, 'item');
    let suffix = 2;
    while (usedItemIds.has(safeId)) {
      safeId = `${sanitizeDocId(item.id, 'item').slice(0, 90)}_${suffix}`;
      suffix += 1;
    }
    usedItemIds.add(safeId);
    itemIdRemap.set(item.id, safeId);
    items[safeId] = sanitizeItemPayload(item, mappedAreaId);
  }

  const allStorageKeys = new Set<string>([
    ...Object.keys(state.checks ?? {}),
    ...Object.keys(state.personnel ?? {}),
    ...Object.keys(state.evidence ?? {}),
    ...Object.keys(state.archiveMeta ?? {}),
  ]);

  const records: Record<string, CloudMonthlyRecordPayload & { updatedAtIso: string }> = {};
  let recordCount = 0;

  for (const storageKey of allStorageKeys) {
    if (recordCount >= 300) break;
    const sepIdx = storageKey.indexOf('::');
    if (sepIdx < 0) continue;
    const monthKey = storageKey.slice(0, sepIdx).trim();
    const rawAreaId = storageKey.slice(sepIdx + 2).trim();
    if (!MONTH_KEY_PATTERN.test(monthKey) || !rawAreaId) continue;

    const mappedAreaId = areaIdRemap.get(rawAreaId) ?? sanitizeDocId(rawAreaId, 'area');
    const recordId = toFirestoreRecordId(monthKey, mappedAreaId);
    if (!recordId) continue;

    records[recordId] = {
      monthKey,
      areaId: mappedAreaId,
      checks: sanitizeChecksMap(state.checks[storageKey], itemIdRemap),
      personnel: sanitizePersonnelPayload(state.personnel[storageKey]),
      evidenceMeta: sanitizeEvidenceMetaPayload(state.evidence[storageKey]),
      updatedAtIso: state.archiveMeta[storageKey]?.updatedAt ?? '',
    };
    recordCount += 1;
  }

  return { areas, items, records };
}

export function cloudDocumentsToState(
  docs: CloudWorkspaceDocuments,
  localExisting?: FiveSState,
  evidenceReviews?: Record<string, EvidenceReviewEntry>,
  evidencePhotos?: Record<string, EvidenceCategoryPhotoDoc>,
): FiveSState {
  const areas: Area[] = sortAreasByCode(
    Object.entries(docs.areas).map(([id, payload]) => ({
      id,
      code: payload.code,
      name: payload.name,
      department: payload.department,
      supervisor: payload.supervisor,
    })),
  );

  const items: ChecklistItem[] = Object.entries(docs.items).map(([id, payload]) => ({
    id,
    areaId: payload.areaId,
    frequency: VALID_FREQUENCIES.includes(payload.frequency) ? payload.frequency : 'daily',
    equipment: payload.equipment,
    assignee: payload.assignee,
  }));

  const checks: Record<string, AreaChecksMap> = {};
  const archiveMeta: Record<string, { updatedAt: string }> = {};
  const personnel: Record<string, PersonnelMeta> = {};
  const evidence: Record<string, EvidenceEntry> = {};

  const resolveCategoryImage = (
    monthKey: string,
    areaId: string,
    catId: EvidenceCategoryId,
    slot: 'beforeImage' | 'afterImage',
    localVal: string,
  ): string => {
    const photoDocId = toFirestoreEvidencePhotoId(monthKey, areaId, catId);
    const cloudDoc = photoDocId ? evidencePhotos?.[photoDocId] : undefined;
    if (cloudDoc) {
      return sanitizeEvidenceImageValue(cloudDoc[slot]);
    }
    return localVal;
  };

  for (const [recordId, rec] of Object.entries(docs.records)) {
    const parsed = fromFirestoreRecordId(recordId);
    const monthKey = rec.monthKey || parsed?.monthKey || '';
    const areaId = rec.areaId || parsed?.areaId || '';
    if (!MONTH_KEY_PATTERN.test(monthKey) || !areaId) continue;

    const storageKey = createStorageKey(monthKey, areaId);
    checks[storageKey] = rec.checks ?? {};

    if (rec.updatedAtIso) {
      archiveMeta[storageKey] = { updatedAt: rec.updatedAtIso };
    }

    if (
      rec.personnel &&
      (rec.personnel.teamLeader || rec.personnel.inspector || rec.personnel.approver)
    ) {
      personnel[storageKey] = {
        teamLeader: rec.personnel.teamLeader ?? '',
        inspector: rec.personnel.inspector ?? '',
        approver: rec.personnel.approver ?? '',
      };
    }

    const localEv = localExisting?.evidence?.[storageKey];
    const localCats = normalizeEvidenceCategories(localEv);
    const meta = rec.evidenceMeta;
    const review = evidenceReviews?.[recordId];
    const hasCloudPhotosForSlice = VALID_CATEGORY_IDS.some((catId) => {
      const photoDocId = toFirestoreEvidencePhotoId(monthKey, areaId, catId);
      const doc = photoDocId ? evidencePhotos?.[photoDocId] : undefined;
      return Boolean(doc && (doc.beforeImage || doc.afterImage));
    });
    const hasMeta =
      meta &&
      Boolean(
        meta.beforeCaption ||
          meta.afterCaption ||
          meta.equipmentBeforeCaption ||
          meta.equipmentAfterCaption ||
          meta.infraBeforeCaption ||
          meta.infraAfterCaption ||
          meta.capturedAt,
      );

    if (hasMeta || localEv || review || hasCloudPhotosForSlice) {
      evidence[storageKey] = buildEvidenceEntry({
        id: storageKey,
        monthKey,
        areaId,
        categories: {
          overview: {
            beforeImage: resolveCategoryImage(
              monthKey,
              areaId,
              'overview',
              'beforeImage',
              localCats.overview.beforeImage,
            ),
            afterImage: resolveCategoryImage(
              monthKey,
              areaId,
              'overview',
              'afterImage',
              localCats.overview.afterImage,
            ),
            beforeCaption: meta?.beforeCaption || localCats.overview.beforeCaption,
            afterCaption: meta?.afterCaption || localCats.overview.afterCaption,
          },
          equipment: {
            beforeImage: resolveCategoryImage(
              monthKey,
              areaId,
              'equipment',
              'beforeImage',
              localCats.equipment.beforeImage,
            ),
            afterImage: resolveCategoryImage(
              monthKey,
              areaId,
              'equipment',
              'afterImage',
              localCats.equipment.afterImage,
            ),
            beforeCaption: meta?.equipmentBeforeCaption || localCats.equipment.beforeCaption,
            afterCaption: meta?.equipmentAfterCaption || localCats.equipment.afterCaption,
          },
          infrastructure: {
            beforeImage: resolveCategoryImage(
              monthKey,
              areaId,
              'infrastructure',
              'beforeImage',
              localCats.infrastructure.beforeImage,
            ),
            afterImage: resolveCategoryImage(
              monthKey,
              areaId,
              'infrastructure',
              'afterImage',
              localCats.infrastructure.afterImage,
            ),
            beforeCaption: meta?.infraBeforeCaption || localCats.infrastructure.beforeCaption,
            afterCaption: meta?.infraAfterCaption || localCats.infrastructure.afterCaption,
          },
        },
        confirmer: review ? review.confirmer : localEv?.confirmer ?? '',
        capturedAt: meta?.capturedAt || localEv?.capturedAt || '',
        notes: review ? review.notes : localEv?.notes ?? '',
      });
    }
  }

  // Merge any cloud evidence photo entries whose monthly record doesn't exist yet
  if (evidencePhotos) {
    for (const [docId, photoDoc] of Object.entries(evidencePhotos)) {
      const parsed = fromFirestoreEvidencePhotoId(docId);
      const monthKey = photoDoc.monthKey || parsed?.monthKey || '';
      const areaId = photoDoc.areaId || parsed?.areaId || '';
      const categoryId = VALID_CATEGORY_IDS.includes(photoDoc.categoryId)
        ? photoDoc.categoryId
        : parsed?.categoryId;
      if (!MONTH_KEY_PATTERN.test(monthKey) || !areaId || !categoryId) continue;

      const cleanBefore = sanitizeEvidenceImageValue(photoDoc.beforeImage);
      const cleanAfter = sanitizeEvidenceImageValue(photoDoc.afterImage);
      if (!cleanBefore && !cleanAfter) continue;

      const storageKey = createStorageKey(monthKey, areaId);
      const baseEntry = evidence[storageKey] ?? localExisting?.evidence?.[storageKey];
      const baseCats = normalizeEvidenceCategories(baseEntry);
      baseCats[categoryId] = {
        ...baseCats[categoryId],
        beforeImage: cleanBefore,
        afterImage: cleanAfter,
      };
      const reviewId = toFirestoreRecordId(monthKey, areaId);
      const review = reviewId ? evidenceReviews?.[reviewId] : undefined;
      evidence[storageKey] = buildEvidenceEntry({
        id: storageKey,
        monthKey,
        areaId,
        categories: baseCats,
        confirmer: review ? review.confirmer : baseEntry?.confirmer ?? '',
        capturedAt: baseEntry?.capturedAt ?? '',
        notes: review ? review.notes : baseEntry?.notes ?? '',
      });
    }
  }

  // Merge any Admin/Supervisor review entries whose monthly record doesn't exist yet
  if (evidenceReviews) {
    for (const [reviewId, review] of Object.entries(evidenceReviews)) {
      const storageKey = createStorageKey(review.monthKey, review.areaId);
      if (evidence[storageKey]) continue;
      if (!review.confirmer && !review.notes) continue;
      const localEv = localExisting?.evidence?.[storageKey];
      evidence[storageKey] = buildEvidenceEntry({
        id: storageKey,
        monthKey: review.monthKey,
        areaId: review.areaId,
        categories: localEv
          ? normalizeEvidenceCategories(localEv)
          : {
              overview: createEmptyCategoryPhotos(),
              equipment: createEmptyCategoryPhotos(),
              infrastructure: createEmptyCategoryPhotos(),
            },
        confirmer: review.confirmer,
        capturedAt: localEv?.capturedAt ?? '',
        notes: review.notes,
      });
      void reviewId;
    }
  }

  return {
    areas,
    items,
    checks,
    archiveMeta,
    personnel,
    evidence,
  };
}

/**
 * Merges real-time cloud photo updates into current workspace state without losing
 * local captions, captured dates, or evaluation notes.
 */
export function mergeEvidencePhotosIntoState(
  state: FiveSState,
  evidencePhotos: Record<string, EvidenceCategoryPhotoDoc>,
): FiveSState {
  let changed = false;
  const nextEvidence: Record<string, EvidenceEntry> = { ...(state.evidence ?? {}) };

  for (const [docId, photoDoc] of Object.entries(evidencePhotos)) {
    const parsed = fromFirestoreEvidencePhotoId(docId);
    const monthKey = photoDoc.monthKey || parsed?.monthKey || '';
    const areaId = photoDoc.areaId || parsed?.areaId || '';
    const categoryId = VALID_CATEGORY_IDS.includes(photoDoc.categoryId)
      ? photoDoc.categoryId
      : parsed?.categoryId;
    if (!MONTH_KEY_PATTERN.test(monthKey) || !areaId || !categoryId) continue;

    const cleanBefore = sanitizeEvidenceImageValue(photoDoc.beforeImage);
    const cleanAfter = sanitizeEvidenceImageValue(photoDoc.afterImage);
    const storageKey = createStorageKey(monthKey, areaId);
    const prevEntry = nextEvidence[storageKey];
    if (!prevEntry && !cleanBefore && !cleanAfter) continue;

    const cats = normalizeEvidenceCategories(prevEntry);
    if (cats[categoryId].beforeImage === cleanBefore && cats[categoryId].afterImage === cleanAfter) {
      continue;
    }

    cats[categoryId] = {
      ...cats[categoryId],
      beforeImage: cleanBefore,
      afterImage: cleanAfter,
    };
    nextEvidence[storageKey] = buildEvidenceEntry({
      id: storageKey,
      monthKey,
      areaId,
      categories: cats,
      confirmer: prevEntry?.confirmer ?? '',
      capturedAt: prevEntry?.capturedAt ?? '',
      notes: prevEntry?.notes ?? '',
    });
    changed = true;
  }

  if (!changed) return state;
  return {
    ...state,
    evidence: nextEvidence,
  };
}

export function buildCloudBackupPayload(
  state: FiveSState,
  monthKey: string,
  label: string,
  createdBy: string,
  createdByName: string,
): Omit<CloudBackupSnapshot, 'id' | 'createdAt'> {
  const cloudDocs = stateToCloudDocuments(state);
  const safeMonthKey = MONTH_KEY_PATTERN.test(monthKey.trim()) ? monthKey.trim() : '2026-12';
  const defaultLabel = `${APP_PACKAGE_NAME} — Sao lưu 5S tháng ${safeMonthKey}`;
  const cleanLabel = clampString(label || defaultLabel, 120) || defaultLabel;
  const cleanCreatorName = clampString(createdByName || 'Quản trị viên 5S', 100) || 'Quản trị viên 5S';

  return {
    label: cleanLabel,
    monthKey: safeMonthKey,
    areaCount: Object.keys(cloudDocs.areas).length,
    itemCount: Object.keys(cloudDocs.items).length,
    recordCount: Object.keys(cloudDocs.records).length,
    areas: cloudDocs.areas,
    items: cloudDocs.items,
    records: cloudDocs.records,
    createdBy: sanitizeDocId(createdBy, 'uid'),
    createdByName: cleanCreatorName,
  };
}

export function restoreStateFromBackup(
  backup: Pick<CloudBackupSnapshot, 'areas' | 'items' | 'records'>,
  localExisting?: FiveSState,
): FiveSState {
  return cloudDocumentsToState(
    {
      areas: backup.areas ?? {},
      items: backup.items ?? {},
      records: backup.records ?? {},
    },
    localExisting,
  );
}
