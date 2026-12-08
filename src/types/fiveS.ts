export type Frequency = 'daily' | 'weekly' | 'monthly';

export type ComplianceStatus = 'pass' | 'warning' | 'fail' | 'pending';

export type TabId =
  | 'dashboard'
  | 'bhvs'
  | 'data'
  | 'evidence'
  | 'feedback'
  | 'proposal'
  | 'archive'
  | 'sheets'
  | 'access'
  | 'guide';

export type EvidenceCategoryId = 'overview' | 'equipment' | 'infrastructure';

export interface EvidenceCategoryPhotos {
  beforeImage: string;
  afterImage: string;
  beforeCaption: string;
  afterCaption: string;
}

export interface Area {
  id: string;
  code: string;
  name: string;
  department: string;
  supervisor: string;
}

export interface ChecklistItem {
  id: string;
  areaId: string;
  frequency: Frequency;
  equipment: string; // Vị trí / Thiết bị
  assignee: string; // Người thực hiện
}

export interface PersonnelMeta {
  teamLeader: string; // Tổ trưởng / Người phụ trách (G2:L2)
  inspector: string; // Người kiểm tra (G3:L3)
  approver: string; // Người phê duyệt (G4:L4)
}

/**
 * Checkbox state for a single (monthKey, areaId) slice.
 * Key: itemId -> Record<dayNumberString, boolean>
 */
export type AreaChecksMap = Record<string, Record<string, boolean>>;

export interface ArchiveEntry {
  storageKey: string; // `${monthKey}::${areaId}`
  monthKey: string; // `YYYY-MM`
  areaId: string;
  jsonPayload: string; // Serialized JSON of AreaChecksMap (mirrors LƯU TRỮ 5S)
  updatedAt: string; // ISO timestamp
}

export interface EvidenceEntry {
  id: string; // `${monthKey}::${areaId}`
  monthKey: string;
  areaId: string;
  /** Legacy mirror of categories.overview fields for backward compatibility */
  beforeImage: string; // Data URL or SVG data URI
  afterImage: string;
  beforeCaption: string;
  afterCaption: string;
  /** 3 standardized 5S before/after photo categories per area */
  categories?: Partial<Record<EvidenceCategoryId, EvidenceCategoryPhotos>>;
  /** Restricted evaluation fields (visible & editable ONLY by Admin and Supervisor) */
  confirmer: string; // Xác nhận của Trưởng Labo (BHVS 002/1!B48:AF54)
  capturedAt: string; // YYYY-MM-DD
  notes: string; // Ghi chú đánh giá
}

export interface EvidenceReviewEntry {
  id: string; // `${monthKey}__${areaId}`
  monthKey: string;
  areaId: string;
  confirmer: string;
  notes: string;
  updatedBy?: string;
  updatedAt?: string;
}

export interface EvidenceCategoryPhotoDoc {
  id: string; // `${monthKey}__${areaId}__${categoryId}`
  monthKey: string;
  areaId: string;
  categoryId: EvidenceCategoryId;
  beforeImage: string;
  afterImage: string;
  updatedBy?: string;
  updatedAt?: string;
}

export interface FiveSState {
  areas: Area[];
  items: ChecklistItem[];
  /** Keyed by `${monthKey}::${areaId}` */
  checks: Record<string, AreaChecksMap>;
  /** Keyed by `${monthKey}::${areaId}` */
  archiveMeta: Record<string, { updatedAt: string }>;
  /** Keyed by `${monthKey}::${areaId}` */
  personnel: Record<string, PersonnelMeta>;
  /** Keyed by `${monthKey}::${areaId}` */
  evidence: Record<string, EvidenceEntry>;
}

export interface ItemComplianceResult {
  completed: number;
  totalApplicable: number;
  rate: number; // 0..100 rounded to 1 decimal
  status: ComplianceStatus;
}

export interface FrequencyBreakdown {
  daily: ItemComplianceResult;
  weekly: ItemComplianceResult;
  monthly: ItemComplianceResult;
}

export interface AreaComplianceResult extends ItemComplianceResult {
  itemCount: number;
  byFrequency: FrequencyBreakdown;
}

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}
