import type {
  Area,
  AreaChecksMap,
  ChecklistItem,
  EvidenceEntry,
  FiveSState,
  Frequency,
  PersonnelMeta,
} from '../types/fiveS';
import { createStorageKey, sortAreasByCode } from './fiveSLogic';

export const APP_PACKAGE_NAME = '5S_HCNSTP';

export const PUBLISHED_APP_URL =
  'https://ais-pre-jw7y2exyz3jxfjgqhqsiwg-825476165305.asia-northeast1.run.app';

const MONTH_KEY_PATTERN = /^[0-9]{4}-[0-9]{2}$/;
const VALID_FREQUENCIES: readonly Frequency[] = ['daily', 'weekly', 'monthly'];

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
  confirmer: string;
  capturedAt: string;
  notes: string;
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
    <title>${safeName} — Hệ Thống Theo Dõi Vệ Sinh 5S</title>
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
      <p>Đang mở ứng dụng dùng chung <strong>${safeName}</strong> (Hệ thống Theo dõi Vệ sinh 5S — BHVS 002/1)...</p>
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
  return {
    beforeCaption: clampString(evidence?.beforeCaption, 300),
    afterCaption: clampString(evidence?.afterCaption, 300),
    confirmer: clampString(evidence?.confirmer, 120),
    capturedAt: clampString(evidence?.capturedAt, 30),
    notes: clampString(evidence?.notes, 500),
  };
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
    const meta = rec.evidenceMeta;
    const hasMeta =
      meta &&
      Boolean(
        meta.beforeCaption || meta.afterCaption || meta.confirmer || meta.capturedAt || meta.notes,
      );

    if (hasMeta || localEv) {
      evidence[storageKey] = {
        id: storageKey,
        monthKey,
        areaId,
        beforeImage: localEv?.beforeImage ?? '',
        afterImage: localEv?.afterImage ?? '',
        beforeCaption: meta?.beforeCaption || localEv?.beforeCaption || '',
        afterCaption: meta?.afterCaption || localEv?.afterCaption || '',
        confirmer: meta?.confirmer || localEv?.confirmer || '',
        capturedAt: meta?.capturedAt || localEv?.capturedAt || '',
        notes: meta?.notes || localEv?.notes || '',
      };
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
