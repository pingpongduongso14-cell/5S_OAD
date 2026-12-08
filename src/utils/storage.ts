import type { FiveSState, Frequency } from '../types/fiveS';
import { createSeedState } from '../data/seedData';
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

  return {
    areas,
    items,
    checks: isPlainObject(state.checks) ? state.checks : {},
    archiveMeta: isPlainObject(state.archiveMeta) ? state.archiveMeta : {},
    personnel: isPlainObject(state.personnel) ? state.personnel : {},
    evidence: isPlainObject(state.evidence) ? state.evidence : {},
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

export function saveFiveSState(state: FiveSState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Gracefully ignore storage quota overflow (e.g., very large unresized photos)
  }
}

export function resetFiveSState(): FiveSState {
  const seed = createSeedState();
  saveFiveSState(seed);
  return seed;
}

/**
 * Resizes an uploaded image File into a compact JPEG Data URL so it stores smoothly
 * in localStorage and renders cleanly in both MINH CHỨNG 5S and BHVS 002/1!B48:AF54.
 */
export function compressImageFile(file: File, maxWidth = 960, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc tệp hình ảnh.'));
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const img = new Image();
      img.onerror = () => reject(new Error('Định dạng hình ảnh không hợp lệ.'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const width = Math.round(img.width * scale);
        const height = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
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

