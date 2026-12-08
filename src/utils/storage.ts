import type { EvidenceEntry, FiveSState, Frequency } from '../types/fiveS';
import { createSeedState } from '../data/seedData';
import { sanitizeEvidenceEntry } from './evidenceLogic';
import { MAX_FEEDBACK_IMAGE_LENGTH } from './feedbackLogic';
import { sortAreasByCode } from './fiveSLogic';

const STORAGE_KEY = 'bhvs_002_1_five_s_state_v1';

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function sanitizeFiveSState(state: FiveSState): FiveSState {
  const safeAreas = Array.isArray(state.areas) ? state.areas : [];
  const safeItems = Array.isArray(state.items) ? state.items : [];

  const usedAreaIds = new Set<string>();
  const areas = sortAreasByCode(
    safeAreas
      .filter((area) => isPlainObject(area))
      .map((area, idx) => {
        const baseId = String(area.id || `area-${idx + 1}`).trim() || `area-${idx + 1}`;
        let id = baseId;
        let suffix = 2;
        while (usedAreaIds.has(id)) {
          id = `${baseId}-${suffix}`;
          suffix += 1;
        }
        usedAreaIds.add(id);
        return {
          id,
          code: String(area.code ?? `KV-${String(idx + 1).padStart(2, '0')}`),
          name: String(area.name ?? `Khu vực ${idx + 1}`),
          department: String(area.department ?? ''),
          supervisor: String(area.supervisor ?? ''),
        };
      }),
  );

  const usedItemIds = new Set<string>();
  const items = safeItems
    .filter((item) => isPlainObject(item))
    .map((item, idx) => {
      const baseId = String(item.id || `item-${idx + 1}`).trim() || `item-${idx + 1}`;
      let id = baseId;
      let suffix = 2;
      while (usedItemIds.has(id)) {
        id = `${baseId}-${suffix}`;
        suffix += 1;
      }
      usedItemIds.add(id);
      const freq: Frequency =
        item.frequency === 'weekly' || item.frequency === 'monthly' ? item.frequency : 'daily';
      return {
        id,
        areaId: String(item.areaId ?? ''),
        frequency: freq,
        equipment: String(item.equipment ?? ''),
        assignee: String(item.assignee ?? ''),
      };
    });

  const evidence: Record<string, EvidenceEntry> = {};
  if (isPlainObject(state.evidence)) {
    for (const [key, rawEv] of Object.entries(state.evidence)) {
      const cleanEv = sanitizeEvidenceEntry(rawEv, key);
      if (cleanEv) {
        evidence[key] = cleanEv;
      }
    }
  }

  return {
    areas,
    items,
    checks: isPlainObject(state.checks) ? state.checks : {},
    archiveMeta: isPlainObject(state.archiveMeta) ? state.archiveMeta : {},
    personnel: isPlainObject(state.personnel) ? state.personnel : {},
    evidence,
  };
}

export function loadFiveSState(): FiveSState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return createSeedState();
    }
    const parsed = JSON.parse(raw) as Partial<FiveSState>;
    if (
      !isPlainObject(parsed) ||
      !Array.isArray(parsed.areas) ||
      !Array.isArray(parsed.items) ||
      !isPlainObject(parsed.checks)
    ) {
      return createSeedState();
    }
    const sanitized = sanitizeFiveSState({
      areas: parsed.areas,
      items: parsed.items,
      checks: parsed.checks,
      archiveMeta: isPlainObject(parsed.archiveMeta) ? parsed.archiveMeta : {},
      personnel: isPlainObject(parsed.personnel) ? parsed.personnel : {},
      evidence: isPlainObject(parsed.evidence) ? parsed.evidence : {},
    });
    return sanitized.areas.length > 0 ? sanitized : createSeedState();
  } catch {
    return createSeedState();
  }
}

export const MAX_EVIDENCE_IMAGE_LENGTH = 180_000;

export function saveFiveSState(state: FiveSState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // If localStorage quota is full due to many accumulated photos, keep areas, items,
    // checks, personnel, and evidence captions/dates intact (photos remain synced in Firestore).
    try {
      const compactEvidence: Record<string, EvidenceEntry> = {};
      for (const [k, ev] of Object.entries(state.evidence ?? {})) {
        const hasCategories = ev.categories;
        compactEvidence[k] = {
          ...ev,
          beforeImage: '',
          afterImage: '',
          categories: hasCategories
            ? {
                overview: {
                  beforeImage: '',
                  afterImage: '',
                  beforeCaption: hasCategories.overview?.beforeCaption ?? ev.beforeCaption ?? '',
                  afterCaption: hasCategories.overview?.afterCaption ?? ev.afterCaption ?? '',
                },
                equipment: {
                  beforeImage: '',
                  afterImage: '',
                  beforeCaption: hasCategories.equipment?.beforeCaption ?? '',
                  afterCaption: hasCategories.equipment?.afterCaption ?? '',
                },
                infrastructure: {
                  beforeImage: '',
                  afterImage: '',
                  beforeCaption: hasCategories.infrastructure?.beforeCaption ?? '',
                  afterCaption: hasCategories.infrastructure?.afterCaption ?? '',
                },
              }
            : undefined,
        };
      }
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ ...state, evidence: compactEvidence }),
      );
    } catch {
      // Ignore unrecoverable storage quota errors
    }
  }
}

export function resetFiveSState(): FiveSState {
  const seed = createSeedState();
  saveFiveSState(seed);
  return seed;
}

function isLikelyImageFile(file: File): boolean {
  const mime = (file.type || '').toLowerCase();
  if (mime.startsWith('image/')) return true;
  if (mime === '' || mime === 'application/octet-stream') {
    if (!file.name) return true;
    return /\.(jpe?g|png|webp|gif|bmp|svg|heic|heif|avif)$/i.test(file.name);
  }
  return false;
}

function renderDrawableToJpegDataUrl(
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  maxDimension: number,
  quality: number,
): string {
  if (!sourceWidth || !sourceHeight || sourceWidth <= 0 || sourceHeight <= 0) {
    throw new Error('Kích thước hình ảnh không hợp lệ.');
  }
  const longestSide = Math.max(sourceWidth, sourceHeight);
  const scale = longestSide > maxDimension ? maxDimension / longestSide : 1;
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Trình duyệt không hỗ trợ xử lý khung hình ảnh.');
  }
  // Fill white canvas backdrop so transparent PNG/SVG assets convert cleanly to JPEG
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(source, 0, 0, width, height);

  const out = canvas.toDataURL('image/jpeg', quality);
  if (!out || !out.startsWith('data:image/') || out.length < 64) {
    throw new Error('Không thể nén hình ảnh từ thiết bị này.');
  }
  return out;
}

function decodeViaImageSrc(
  src: string,
  maxDimension: number,
  quality: number,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onerror = () => reject(new Error('Định dạng hình ảnh không hợp lệ hoặc chưa được hỗ trợ.'));
    img.onload = () => {
      try {
        const naturalW = img.naturalWidth || img.width;
        const naturalH = img.naturalHeight || img.height;
        resolve(renderDrawableToJpegDataUrl(img, naturalW, naturalH, maxDimension, quality));
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Không thể chuyển đổi hình ảnh.'));
      }
    };
    img.src = src;
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc tệp hình ảnh từ thiết bị.'));
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:')) {
        resolve(reader.result);
      } else {
        reject(new Error('Dữ liệu tệp hình ảnh không hợp lệ.'));
      }
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Resizes and converts an uploaded mobile/desktop image File into a compact JPEG Data URL
 * using createImageBitmap / ObjectURL first to avoid mobile Safari & WebView base64 memory spikes,
 * while scaling cleanly by the longest edge (portrait or landscape).
 */
export async function compressImageFile(
  file: File,
  maxDimension = 960,
  quality = 0.82,
): Promise<string> {
  if (!isLikelyImageFile(file)) {
    throw new Error('Vui lòng chỉ chọn tệp hình ảnh (JPG, PNG, WebP...).');
  }

  // 1. Prefer createImageBitmap (respects EXIF orientation natively & low memory on iOS/Android)
  if (typeof window !== 'undefined' && typeof window.createImageBitmap === 'function') {
    let bitmap: ImageBitmap | null = null;
    try {
      bitmap = await window.createImageBitmap(file);
      return renderDrawableToJpegDataUrl(
        bitmap,
        bitmap.width,
        bitmap.height,
        maxDimension,
        quality,
      );
    } catch {
      // Fallback cleanly to ObjectURL / FileReader below (e.g., SVG or unsupported bitmap)
    } finally {
      bitmap?.close();
    }
  }

  // 2. Try ObjectURL before loading the full file as a base64 string into RAM
  if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    const objectUrl = URL.createObjectURL(file);
    try {
      return await decodeViaImageSrc(objectUrl, maxDimension, quality);
    } catch {
      // Fallback to FileReader below
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  // 3. Final fallback: FileReader Data URL
  const rawDataUrl = await readFileAsDataUrl(file);
  return decodeViaImageSrc(rawDataUrl, maxDimension, quality);
}

/**
 * Compresses a 5S evidence photo into a compact JPEG Data URL guaranteed to fit
 * within Firestore /fiveSEvidencePhotos field limits (MAX_EVIDENCE_IMAGE_LENGTH).
 */
export async function compressEvidenceImageFile(file: File): Promise<string> {
  const attempts: Array<[number, number]> = [
    [960, 0.78],
    [840, 0.68],
    [720, 0.56],
    [560, 0.44],
    [420, 0.34],
  ];
  for (const [maxDim, quality] of attempts) {
    const dataUrl = await compressImageFile(file, maxDim, quality);
    if (dataUrl.length <= MAX_EVIDENCE_IMAGE_LENGTH) {
      return dataUrl;
    }
  }
  throw new Error('Ảnh có dung lượng quá lớn. Vui lòng chọn ảnh nhỏ hơn hoặc chụp lại.');
}

/**
 * Compresses a feedback photo into a compact JPEG Data URL guaranteed to fit
 * within the Firestore document field limit (MAX_FEEDBACK_IMAGE_LENGTH).
 */
export async function compressFeedbackImageFile(file: File): Promise<string> {
  const attempts: Array<[number, number]> = [
    [800, 0.72],
    [640, 0.56],
    [480, 0.45],
    [360, 0.38],
  ];
  for (const [maxWidth, quality] of attempts) {
    const dataUrl = await compressImageFile(file, maxWidth, quality);
    if (dataUrl.length <= MAX_FEEDBACK_IMAGE_LENGTH) {
      return dataUrl;
    }
  }
  throw new Error('Hình ảnh có dung lượng quá lớn. Vui lòng chọn ảnh nhỏ hơn hoặc chụp lại.');
}

