import type { FiveSState } from '../types/fiveS';
import { createSeedState } from '../data/seedData';
import { sortAreasByCode } from './fiveSLogic';

const STORAGE_KEY = 'bhvs_002_1_five_s_state_v1';

export function sanitizeFiveSState(state: FiveSState): FiveSState {
  const usedAreaIds = new Set<string>();
  const areas = sortAreasByCode(
    state.areas.map((area, idx) => {
      const baseId = (area.id || `area-${idx + 1}`).trim() || `area-${idx + 1}`;
      let id = baseId;
      let suffix = 2;
      while (usedAreaIds.has(id)) {
        id = `${baseId}-${suffix}`;
        suffix += 1;
      }
      usedAreaIds.add(id);
      return id === area.id ? area : { ...area, id };
    }),
  );

  const usedItemIds = new Set<string>();
  const items = state.items.map((item, idx) => {
    const baseId = (item.id || `item-${idx + 1}`).trim() || `item-${idx + 1}`;
    let id = baseId;
    let suffix = 2;
    while (usedItemIds.has(id)) {
      id = `${baseId}-${suffix}`;
      suffix += 1;
    }
    usedItemIds.add(id);
    return id === item.id ? item : { ...item, id };
  });

  return {
    ...state,
    areas,
    items,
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
      !parsed ||
      !Array.isArray(parsed.areas) ||
      !Array.isArray(parsed.items) ||
      typeof parsed.checks !== 'object'
    ) {
      return createSeedState();
    }
    return sanitizeFiveSState({
      areas: parsed.areas,
      items: parsed.items,
      checks: parsed.checks ?? {},
      archiveMeta: parsed.archiveMeta ?? {},
      personnel: parsed.personnel ?? {},
      evidence: parsed.evidence ?? {},
    });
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
