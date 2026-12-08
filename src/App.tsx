import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { ClipboardCheck, Eye, Menu, Printer } from 'lucide-react';
import { AccessControlView } from './components/AccessControlView';
import { ArchiveView } from './components/ArchiveView';
import { BhvsSheetView } from './components/BhvsSheetView';
import { DashboardView } from './components/DashboardView';
import { DataCatalogView } from './components/DataCatalogView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { EvidenceView } from './components/EvidenceView';
import { FeedbackView } from './components/FeedbackView';
import { GoogleSheetsView } from './components/GoogleSheetsView';
import { LoginGate } from './components/LoginGate';
import { AreaModal, ItemModal } from './components/Modals';
import { ProposalView } from './components/ProposalView';
import { Sidebar } from './components/Sidebar';
import { SopGuideView } from './components/SopGuideView';
import { DEFAULT_MONTH_KEY, DEFAULT_SELECTED_DAY } from './data/seedData';
import type {
  Area,
  ChecklistItem,
  EvidenceEntry,
  FiveSState,
  Frequency,
  PersonnelMeta,
  TabId,
} from './types/fiveS';
import {
  buildCloudBackupPayload,
  cloudDocumentsToState,
  mergeEvidencePhotosIntoState,
  restoreStateFromBackup,
  type CloudBackupSnapshot,
} from './utils/cloudSyncLogic';
import {
  createCloudBackupSnapshot,
  createFeedbackRecord,
  createOrUpdateAuthorizedUser,
  createProposalRecord,
  deleteAccessRequestRecord,
  deleteAuthorizedUserRecord,
  deleteCloudAreaAndItems,
  deleteCloudBackupSnapshot,
  deleteCloudItem,
  deleteFeedbackRecord,
  deleteProposalRecord,
  ensureBootstrappedAdminRecord,
  fetchCloudBackups,
  fetchEvidencePhotosOnce,
  fetchEvidenceReviewsOnce,
  fetchFeedbackEmailSettingsOnce,
  fetchFiveSWorkspaceOnce,
  fetchOwnAuthorizationOnce,
  pushFullWorkspaceToCloud,
  reviewAccessRequest,
  saveFeedbackEmailSettings,
  submitOwnAccessRequest,
  subscribeAccessRequests,
  subscribeAuthorizedUsers,
  subscribeEvidencePhotos,
  subscribeFeedbackRecords,
  subscribeOwnAccessRequest,
  subscribeOwnAuthorization,
  subscribeProposalRecords,
  updateAuthorizedUserFields,
  updateFeedbackRecord,
  updateProposalRecord,
  upsertCloudArea,
  upsertCloudEvidencePhotos,
  upsertCloudEvidenceReview,
  upsertCloudItem,
  upsertCloudMonthlyRecord,
} from './utils/firebaseDb';
import {
  buildEvidenceEntry,
  createEmptyCategoryPhotos,
  normalizeEvidenceCategories,
  stripStateEvidenceEvaluation,
} from './utils/evidenceLogic';
import {
  DEFAULT_FEEDBACK_EMAIL_SETTINGS,
  type FeedbackEmailSettings,
  type FeedbackInput,
  type FeedbackRecord,
} from './utils/feedbackLogic';
import type { ProposalInput, ProposalRecord } from './utils/proposalLogic';
import {
  computeSystemCompliance,
  createStorageKey,
  formatMonthLabel,
  sortAreasByCode,
} from './utils/fiveSLogic';
import {
  formatFirebaseAuthError,
  type ValidatedRegistration,
} from './utils/authValidation';
import {
  completeGoogleRedirectIfNeeded,
  googleSignIn,
  initAuth,
  logout,
  registerWithEmailPassword,
  reloadAuthUser,
  resendVerificationEmail,
  sendPasswordReset,
  signInForAppAccess,
  signInWithEmailPassword,
  subscribeAuthUser,
} from './utils/googleAuth';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  canAccessFeedback,
  canAccessProposals,
  canCreateFeedback,
  canCreateProposal,
  canEditFiveS,
  canEvaluateEvidence,
  canManageAccess,
  canManageCatalog,
  canOperateAreaFiveS,
  canUploadAreaEvidence,
  canVerifyPersonnel,
  canViewFeedbackContent,
  emailToDocId,
  formatRolesLabel,
  getPrimaryRole,
  hasRole,
  isBootstrappedAdminEmail,
  isScopedAuditorOnly,
  normalizeEmail,
  normalizeRoles,
  resolveEffectiveAccess,
  type AccessRequestInput,
  type AccessRequestRecord,
  type AuthorizedUserInput,
  type AuthorizedUserRecord,
  type RequestStatus,
  type UserRole,
} from './utils/rbacLogic';
import {
  loadFiveSState,
  resetFiveSState,
  sanitizeFiveSState,
  saveFiveSState,
} from './utils/storage';

const TAB_TITLES: Record<TabId, { sheet: string; title: string }> = {
  dashboard: { sheet: 'DASHBOARD', title: 'Bảng điều khiển' },
  bhvs: { sheet: 'BHVS 002/1', title: 'Phiếu theo dõi 5S' },
  data: { sheet: 'DATA', title: 'Danh mục dữ liệu' },
  evidence: { sheet: 'MINH CHỨNG 5S', title: 'Ảnh minh chứng 5S' },
  feedback: { sheet: 'PHẢN ÁNH 5S', title: 'Phản ánh' },
  proposal: { sheet: 'KIẾN NGHỊ 5S', title: 'Kiến nghị' },
  archive: { sheet: 'LƯU TRỮ 5S', title: 'Sao lưu & Xuất bản' },
  sheets: { sheet: 'GOOGLE SHEETS', title: 'Đồng bộ Google Sheets' },
  access: { sheet: 'PHÂN QUYỀN', title: 'Phân quyền đăng nhập' },
  guide: { sheet: 'HƯỚNG DẪN', title: 'Quy trình hướng dẫn' },
};

const PREVIEW_AUDITOR_AREAS = ['area-line-a', 'area-qc-lab'];

const PREVIEW_USERS_SEED: AuthorizedUserRecord[] = [
  {
    id: emailToDocId(BOOTSTRAPPED_ADMIN_EMAIL),
    email: BOOTSTRAPPED_ADMIN_EMAIL,
    displayName: 'Quản trị hệ thống 5S',
    department: 'Ban Quản lý 5S',
    role: 'admin',
    roles: ['admin'],
    status: 'active',
    note: 'Tài khoản quản trị gốc',
    assignedAreaIds: [],
    grantedBy: 'system',
    updatedAt: new Date().toISOString(),
  },
  {
    id: emailToDocId('vutha@case-smq.vn'),
    email: 'vutha@case-smq.vn',
    displayName: 'Vũ Thị Hà',
    department: 'Trưởng phòng QA / Lab',
    role: 'supervisor',
    roles: ['supervisor'],
    status: 'active',
    note: 'Tài khoản email công ty Trưởng phòng (nhận phản ánh 5S)',
    assignedAreaIds: [],
    grantedBy: 'system',
    updatedAt: new Date().toISOString(),
  },
  {
    id: emailToDocId('le.hoang.nam@company.vn'),
    email: 'le.hoang.nam@company.vn',
    displayName: 'Lê Hoàng Nam',
    department: 'Lab Vi sinh',
    role: 'supervisor',
    roles: ['supervisor', 'auditor'],
    status: 'active',
    note: 'Giám sát toàn bộ 5S kiêm thực hiện trực tiếp tại Lab',
    assignedAreaIds: PREVIEW_AUDITOR_AREAS,
    grantedBy: 'system',
    updatedAt: new Date().toISOString(),
  },
  {
    id: emailToDocId('to.truong.5s@company.vn'),
    email: 'to.truong.5s@company.vn',
    displayName: 'Nguyễn Minh Tuấn',
    department: 'Lab Hóa',
    role: 'auditor',
    roles: ['auditor'],
    status: 'active',
    note: 'Phụ trách chấm BHVS 002/1 hàng ngày',
    assignedAreaIds: PREVIEW_AUDITOR_AREAS,
    grantedBy: 'system',
    updatedAt: new Date().toISOString(),
  },
  {
    id: emailToDocId('giam.sat.chatluong@company.vn'),
    email: 'giam.sat.chatluong@company.vn',
    displayName: 'Trần Thị Thu Hà',
    department: 'Phòng QA / KCS',
    role: 'viewer',
    roles: ['viewer'],
    status: 'active',
    note: 'Xem báo cáo tuân thủ định kỳ',
    assignedAreaIds: [],
    grantedBy: 'system',
    updatedAt: new Date().toISOString(),
  },
];

const PREVIEW_REQUESTS_SEED: AccessRequestRecord[] = [
  {
    id: 'preview-req-1',
    uid: 'preview-req-1',
    email: 'pham.van.hung@company.vn',
    displayName: 'Phạm Văn Hùng',
    department: 'Lab Cơ lý',
    reason: 'Đề nghị cấp quyền giám sát & thực hiện 5S khu vực Lab',
    status: 'pending',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

const PREVIEW_PHOTO_LAB_1 = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420" viewBox="0 0 640 420"><rect width="640" height="420" fill="#f1f5f9"/><rect x="32" y="32" width="576" height="356" rx="14" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/><rect x="64" y="72" width="220" height="160" rx="8" fill="#fef2f2" stroke="#fca5a5" stroke-width="2"/><rect x="312" y="72" width="264" height="72" rx="8" fill="#f0fdfa" stroke="#99f6e4" stroke-width="2"/><rect x="312" y="160" width="264" height="72" rx="8" fill="#fffbeb" stroke="#fcd34d" stroke-width="2"/><text x="64" y="290" font-family="sans-serif" font-size="22" font-weight="700" fill="#0f172a">Hiện trường Lab Hóa · Tầng 2</text><text x="64" y="326" font-family="sans-serif" font-size="16" fill="#475569">Khay dung môi chưa dán nhãn 5S &amp; vạch phân luồng bị mờ</text></svg>',
)}`;

const PREVIEW_PHOTO_LAB_2 = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420" viewBox="0 0 640 420"><rect width="640" height="420" fill="#f1f5f9"/><rect x="32" y="32" width="576" height="356" rx="14" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/><rect x="64" y="72" width="512" height="150" rx="8" fill="#ecfdf5" stroke="#6ee7b7" stroke-width="2"/><text x="64" y="286" font-family="sans-serif" font-size="22" font-weight="700" fill="#0f172a">Hiện trường Lab Vi sinh · Tầng 1</text><text x="64" y="322" font-family="sans-serif" font-size="16" fill="#475569">Tủ dụng cụ đã sắp xếp sơ bộ, chờ bổ sung tem vị trí</text></svg>',
)}`;

const PREVIEW_FEEDBACK_SEED: FeedbackRecord[] = [
  {
    id: 'fb-preview-1',
    title: 'Khay hóa chất chưa dán nhãn 5S và đặt gần lối thoát hiểm',
    lab: 'Lab Hóa',
    areaId: 'area-qc-lab',
    areaCode: 'KV-03',
    areaName: 'Phòng Kiểm nghiệm QC',
    floor: 'Tầng 2',
    locationDetail: 'Dãy tủ hóa chất số 2, sát cửa ra hành lang',
    reportedAt: '2026-12-07T09:15',
    description:
      'Phát hiện 03 khay chai dung môi chưa có nhãn nhận diện 5S và để tràn ra ngoài vạch vàng phân luồng. Đề nghị sắp xếp lại vào tủ chống cháy nổ trước 16:00 hôm nay.',
    severity: 'high',
    status: 'open',
    resolutionNote: '',
    images: [PREVIEW_PHOTO_LAB_1],
    reporterId: 'preview-supervisor',
    reporterName: 'Lê Hoàng Nam',
    updatedBy: 'preview-supervisor',
    createdAt: '2026-12-07T09:15:00.000Z',
    updatedAt: '2026-12-07T09:15:00.000Z',
  },
  {
    id: 'fb-preview-2',
    title: 'Thiếu tem định vị dụng cụ vệ sinh tại bàn chuẩn bị mẫu',
    lab: 'Lab Vi sinh',
    areaId: 'area-line-a',
    areaCode: 'KV-01',
    areaName: 'Dây chuyền Lắp ráp A',
    floor: 'Tầng 1',
    locationDetail: 'Khu vực bàn chuẩn bị mẫu số 1',
    reportedAt: '2026-12-06T14:40',
    description:
      'Giá treo dụng cụ vệ sinh bị bong 02 tem định vị sau đợt tổng vệ sinh cuối tuần. Đã yêu cầu tổ trưởng in bổ sung tem mới.',
    severity: 'medium',
    status: 'in_progress',
    resolutionNote: 'Đang in lại tem chống nước, dự kiến dán hoàn thiện trong ca chiều.',
    images: [PREVIEW_PHOTO_LAB_2],
    reporterId: 'preview-admin',
    reporterName: 'Quản trị hệ thống 5S',
    updatedBy: 'preview-admin',
    createdAt: '2026-12-06T14:40:00.000Z',
    updatedAt: '2026-12-06T15:10:00.000Z',
  },
];

const PREVIEW_PROPOSAL_SEED: ProposalRecord[] = [
  {
    id: 'prop-preview-1',
    title: 'Đề xuất bàn giao khu vực tủ dung môi KV-03 sang nhóm Lab Hóa phụ trách',
    category: 'area_change',
    priority: 'high',
    status: 'reviewing',
    areaId: 'area-qc-lab',
    areaCode: 'KV-03',
    areaName: 'Phòng Kiểm nghiệm QC',
    proposedAreaChange:
      'Chuyển phân công kiểm tra hàng ngày khu vực tủ dung môi số 2 sang nhóm Lab Hóa do tần suất sử dụng dung môi trực tiếp cao.',
    processImprovement:
      'Gộp checklist kiểm tra nhãn hạn dùng dung môi vào phiếu BHVS 002/1 đầu ca.',
    proposedSolution:
      'Bổ sung tem màu xanh cho nhóm hóa chất kiểm nghiệm định kỳ và vạch kẻ định vị khay.',
    expectedBenefit: 'Rõ trách nhiệm khu vực phụ trách, giảm chồng chéo khi bàn giao ca.',
    reviewNote: 'Đang lấy ý kiến trưởng nhóm Lab Hóa trước khi trình Trưởng phòng phê duyệt.',
    recipientEmail: 'vutha@case-smq.vn',
    images: [],
    submittedAt: '2026-12-07T10:30',
    proposerId: 'preview-auditor',
    proposerName: 'Nguyễn Minh Tuấn',
    updatedBy: 'preview-supervisor',
    createdAt: '2026-12-07T10:30:00.000Z',
    updatedAt: '2026-12-07T14:00:00.000Z',
  },
  {
    id: 'prop-preview-2',
    title: 'Cải tiến quy trình vệ sinh bàn chuẩn bị mẫu và trang bị mã QR định vị dụng cụ',
    category: 'process_improvement',
    priority: 'normal',
    status: 'submitted',
    areaId: 'area-line-a',
    areaCode: 'KV-01',
    areaName: 'Dây chuyền Lắp ráp A',
    proposedAreaChange: '',
    processImprovement:
      'Chuẩn hóa thời gian 5 phút cuối mỗi ca cho việc lau dọn, đối chiếu khay dụng cụ và chụp ảnh Sau 5S cố định góc.',
    proposedSolution:
      'In bảng sơ đồ bóng dụng cụ chống thấm nước và dán mã QR hướng dẫn pha dung dịch sát khuẩn chuẩn.',
    expectedBenefit: 'Giảm 30% thời gian sắp xếp lại bàn mẫu trước ca kế tiếp.',
    reviewNote: '',
    recipientEmail: 'vutha@case-smq.vn',
    images: [],
    submittedAt: '2026-12-08T08:15',
    proposerId: 'preview-supervisor',
    proposerName: 'Lê Hoàng Nam',
    updatedBy: 'preview-supervisor',
    createdAt: '2026-12-08T08:15:00.000Z',
    updatedAt: '2026-12-08T08:15:00.000Z',
  },
];

function isAutostartPreview(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('autostart') === '1';
}

function getPreviewRoleParam(): UserRole {
  if (typeof window === 'undefined') return 'admin';
  const param = new URLSearchParams(window.location.search).get('role');
  if (param === 'supervisor' || param === 'auditor' || param === 'viewer' || param === 'admin') {
    return param;
  }
  return 'admin';
}

function FiveSWorkspace() {
  const [previewMode, setPreviewMode] = useState<boolean>(() => isAutostartPreview());
  const [state, setState] = useState<FiveSState>(() => loadFiveSState());
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [monthKey, setMonthKey] = useState<string>(DEFAULT_MONTH_KEY);
  const [selectedDay, setSelectedDay] = useState<number>(DEFAULT_SELECTED_DAY);
  const [selectedAreaId, setSelectedAreaId] = useState<string>(
    () => state.areas[0]?.id ?? '',
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Modal state
  const [areaModalOpen, setAreaModalOpen] = useState(false);
  const [editingArea, setEditingArea] = useState<Area | null>(null);
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ChecklistItem | null>(null);
  const [itemModalAreaId, setItemModalAreaId] = useState<string>('');

  // Firebase Auth & RBAC state
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authRevision, setAuthRevision] = useState<number>(0);
  const [authReady, setAuthReady] = useState<boolean>(previewMode);
  const [ownAuthDoc, setOwnAuthDoc] = useState<AuthorizedUserRecord | null>(null);
  const [ownAuthLoaded, setOwnAuthLoaded] = useState<boolean>(previewMode);
  const [ownAccessRequest, setOwnAccessRequest] = useState<AccessRequestRecord | null>(null);
  const [pendingRegDraft, setPendingRegDraft] = useState<AccessRequestInput | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.sessionStorage.getItem('5s_oad_pending_reg_draft');
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<AccessRequestInput>;
      if (parsed.displayName || parsed.department) {
        return {
          displayName: String(parsed.displayName ?? ''),
          department: String(parsed.department ?? ''),
          reason: String(parsed.reason ?? ''),
        };
      }
      return null;
    } catch {
      return null;
    }
  });
  const [isAppSigningIn, setIsAppSigningIn] = useState<boolean>(false);
  const [appAuthError, setAppAuthError] = useState<string>('');
  const [firestoreFatalError, setFirestoreFatalError] = useState<Error | null>(null);

  // Admin RBAC lists (Firestore in real mode, local state in ?autostart=1 preview mode)
  const [authorizedUsers, setAuthorizedUsers] = useState<AuthorizedUserRecord[]>(() =>
    previewMode ? PREVIEW_USERS_SEED : [],
  );
  const [accessRequests, setAccessRequests] = useState<AccessRequestRecord[]>(() =>
    previewMode ? PREVIEW_REQUESTS_SEED : [],
  );
  const [adminListsLoading, setAdminListsLoading] = useState<boolean>(false);

  // Admin & Supervisor-only 5S Feedback list & Department Head email config
  const [feedbackRecords, setFeedbackRecords] = useState<FeedbackRecord[]>(() =>
    previewMode && canAccessFeedback(getPreviewRoleParam()) ? PREVIEW_FEEDBACK_SEED : [],
  );
  const [feedbackLoading, setFeedbackLoading] = useState<boolean>(false);
  const [feedbackEmailSettings, setFeedbackEmailSettings] = useState<FeedbackEmailSettings>(
    () => DEFAULT_FEEDBACK_EMAIL_SETTINGS,
  );

  // 5S Improvement Proposals (Kiến nghị)
  const [proposalRecords, setProposalRecords] = useState<ProposalRecord[]>(() => {
    if (!previewMode) return [];
    const roleParam = getPreviewRoleParam();
    if (canAccessProposals(roleParam)) return PREVIEW_PROPOSAL_SEED;
    if (roleParam === 'auditor') {
      return PREVIEW_PROPOSAL_SEED.filter((p) => p.proposerId === 'preview-auditor');
    }
    return [];
  });
  const [proposalLoading, setProposalLoading] = useState<boolean>(false);

  // Google Sheets OAuth in-memory token status
  const [needsGoogleAuth, setNeedsGoogleAuth] = useState<boolean>(true);
  const [isGoogleLoggingIn, setIsGoogleLoggingIn] = useState<boolean>(false);
  const [googleAuthError, setGoogleAuthError] = useState<string>('');

  // Cloud workspace sync & backup snapshots state
  const [cloudSyncBusy, setCloudSyncBusy] = useState<boolean>(false);
  const [lastCloudSyncAt, setLastCloudSyncAt] = useState<string | null>(null);
  const [cloudBackups, setCloudBackups] = useState<CloudBackupSnapshot[]>([]);
  const [backupsLoading, setBackupsLoading] = useState<boolean>(false);
  const cloudHydratedRef = useRef<boolean>(false);
  const personnelSyncTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const stateRef = useRef<FiveSState>(state);
  stateRef.current = state;

  // Bubble fatal Firestore permission errors into ErrorBoundary cleanly
  if (firestoreFatalError) {
    throw firestoreFatalError;
  }

  // Subscribe to Firebase Auth state & resolve Google redirect result if returning from redirect
  useEffect(() => {
    if (previewMode) return;
    let active = true;
    let resolvedAuth = false;

    // Hard safety timeout so mobile WebViews / blocked IndexedDB never hang infinitely on boot
    const authTimeout = window.setTimeout(() => {
      if (active && !resolvedAuth) {
        resolvedAuth = true;
        setAuthReady(true);
        setOwnAuthLoaded(true);
      }
    }, 6000);

    void completeGoogleRedirectIfNeeded()
      .then((redirectedUser) => {
        if (active && redirectedUser) {
          setAuthUser(redirectedUser);
          setAuthRevision((v) => v + 1);
        }
      })
      .catch((err) => {
        if (active) {
          const host = typeof window !== 'undefined' ? window.location.hostname : '';
          setAppAuthError(formatFirebaseAuthError(err, host));
        }
      });

    const unsubscribe = subscribeAuthUser((user) => {
      resolvedAuth = true;
      window.clearTimeout(authTimeout);
      setAuthUser(user);
      setAuthRevision((v) => v + 1);
      setAuthReady(true);
      if (!user) {
        setOwnAuthDoc(null);
        setOwnAuthLoaded(true);
        setOwnAccessRequest(null);
      }
    });
    return () => {
      active = false;
      window.clearTimeout(authTimeout);
      unsubscribe();
    };
  }, [previewMode]);

  // Keep Google Sheets OAuth token readiness synced
  useEffect(() => {
    const unsubscribe = initAuth(
      () => {
        setNeedsGoogleAuth(false);
        setGoogleAuthError('');
      },
      () => {
        setNeedsGoogleAuth(true);
      },
    );
    return unsubscribe;
  }, []);

  // Show packaged app name (e.g. 5S_OAD) in browser tab title when opened from packaged link
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const appPkg = new URLSearchParams(window.location.search).get('app')?.trim();
    if (appPkg && /^[a-zA-Z0-9_-]{2,40}$/.test(appPkg)) {
      document.title = appPkg;
    }
  }, []);

  // Subscribe to own authorization record once verified Firebase user is signed in
  useEffect(() => {
    if (previewMode || !authReady) return;
    if (!authUser || !authUser.email || !authUser.emailVerified) {
      setOwnAuthDoc(null);
      setOwnAuthLoaded(true);
      return;
    }

    let active = true;
    let settled = false;
    setOwnAuthLoaded(false);
    const userEmail = authUser.email;
    const isOwner = isBootstrappedAdminEmail(userEmail);
    if (isOwner) {
      void ensureBootstrappedAdminRecord(authUser.uid, authUser.displayName).catch(() => {
        // Non-blocking seed if owner doc doesn't exist yet
      });
    }

    // Hard safety timeout for slow/restricted mobile carrier networks
    const authDocTimeout = window.setTimeout(() => {
      if (!active || settled) return;
      void fetchOwnAuthorizationOnce(userEmail)
        .then((record) => {
          if (!active || settled) return;
          settled = true;
          setOwnAuthDoc(record);
          setOwnAuthLoaded(true);
        })
        .catch(() => {
          if (!active || settled) return;
          settled = true;
          setOwnAuthLoaded(true);
          if (!isOwner) {
            setAppAuthError(
              'Kết nối máy chủ phân quyền chậm trên mạng di động. Vui lòng nhấn "Kiểm tra lại quyền" hoặc chuyển sang Wi-Fi/4G ổn định hơn.',
            );
          }
        });
    }, 8000);

    const unsubscribe = subscribeOwnAuthorization(
      userEmail,
      (record) => {
        if (!active) return;
        settled = true;
        window.clearTimeout(authDocTimeout);
        setOwnAuthDoc(record);
        setOwnAuthLoaded(true);
      },
      (err) => {
        if (!active) return;
        settled = true;
        window.clearTimeout(authDocTimeout);
        setOwnAuthLoaded(true);
        if (!isOwner) {
          setAppAuthError(
            'Không thể đọc trạng thái phân quyền tài khoản từ hệ thống. Hãy nhấn "Kiểm tra lại quyền" hoặc đăng xuất và đăng nhập lại.',
          );
        } else {
          console.error(err);
        }
      },
    );
    return () => {
      active = false;
      window.clearTimeout(authDocTimeout);
      unsubscribe();
    };
  }, [previewMode, authReady, authUser, authRevision]);

  const effectiveAccess = useMemo(() => {
    if (previewMode) {
      const previewRole = getPreviewRoleParam();
      if (previewRole === 'supervisor') {
        return {
          authorized: true,
          reason: 'ok' as const,
          role: 'supervisor' as UserRole,
          roles: ['supervisor', 'auditor'] as UserRole[],
          isBootstrappedAdmin: false,
          displayName: 'Lê Hoàng Nam',
          department: 'Lab Vi sinh',
          assignedAreaIds: PREVIEW_AUDITOR_AREAS,
        };
      }
      if (previewRole === 'auditor') {
        return {
          authorized: true,
          reason: 'ok' as const,
          role: 'auditor' as UserRole,
          roles: ['auditor'] as UserRole[],
          isBootstrappedAdmin: false,
          displayName: 'Nguyễn Minh Tuấn',
          department: 'Lab Hóa',
          assignedAreaIds: PREVIEW_AUDITOR_AREAS,
        };
      }
      if (previewRole === 'viewer') {
        return {
          authorized: true,
          reason: 'ok' as const,
          role: 'viewer' as UserRole,
          roles: ['viewer'] as UserRole[],
          isBootstrappedAdmin: false,
          displayName: 'Trần Thị Thu Hà',
          department: 'Phòng QA / KCS',
          assignedAreaIds: [],
        };
      }
      return {
        authorized: true,
        reason: 'ok' as const,
        role: 'admin' as UserRole,
        roles: ['admin'] as UserRole[],
        isBootstrappedAdmin: true,
        displayName: 'Quản trị hệ thống 5S',
        department: 'Ban Quản lý 5S',
        assignedAreaIds: [],
      };
    }
    return resolveEffectiveAccess(
      authUser?.email,
      Boolean(authUser?.emailVerified),
      ownAuthDoc,
      authUser?.displayName ?? '',
    );
  }, [previewMode, authUser, ownAuthDoc, authRevision]);

  const isAdmin = effectiveAccess.authorized && canManageAccess(effectiveAccess.roles);
  const canViewFeedback =
    effectiveAccess.authorized && canViewFeedbackContent(effectiveAccess.roles);
  const canEvaluate =
    effectiveAccess.authorized && canEvaluateEvidence(effectiveAccess.roles);
  const canSubmitFeedback = effectiveAccess.authorized && canCreateFeedback(effectiveAccess.roles);
  const canManageProposals =
    effectiveAccess.authorized && canAccessProposals(effectiveAccess.roles);
  const canSubmitProposal = effectiveAccess.authorized && canCreateProposal(effectiveAccess.roles);
  const canEdit = effectiveAccess.authorized && canEditFiveS(effectiveAccess.roles);
  const canAdminCatalog = effectiveAccess.authorized && canManageCatalog(effectiveAccess.roles);
  const canEditPersonnel = effectiveAccess.authorized && canVerifyPersonnel(effectiveAccess.roles);
  const isScopedAuditor = effectiveAccess.authorized && isScopedAuditorOnly(effectiveAccess.roles);
  const isSupervisorOnly =
    effectiveAccess.authorized && !isAdmin && hasRole(effectiveAccess.roles, 'supervisor');

  const canEditArea = useCallback(
    (areaId: string) =>
      effectiveAccess.authorized &&
      canOperateAreaFiveS(effectiveAccess.roles, effectiveAccess.assignedAreaIds, areaId),
    [effectiveAccess],
  );

  const canUploadEvidenceForArea = useCallback(
    (areaId: string) =>
      effectiveAccess.authorized &&
      canUploadAreaEvidence(effectiveAccess.roles, effectiveAccess.assignedAreaIds, areaId),
    [effectiveAccess],
  );

  const assignedAreaCodes = useMemo(() => {
    if (!isScopedAuditor) return [];
    const byId = new Map(state.areas.map((a) => [a.id, a.code]));
    return effectiveAccess.assignedAreaIds
      .map((id) => byId.get(id))
      .filter((code): code is string => Boolean(code));
  }, [isScopedAuditor, effectiveAccess.assignedAreaIds, state.areas]);

  // Subscribe to own access request when signed in but not authorized
  useEffect(() => {
    if (previewMode || !authReady || !authUser || !authUser.emailVerified) return;
    if (effectiveAccess.authorized) {
      setOwnAccessRequest(null);
      return;
    }
    const unsubscribe = subscribeOwnAccessRequest(
      authUser.uid,
      (req) => setOwnAccessRequest(req),
      () => {
        // Keep LoginGate responsive even if own request doc doesn't exist yet
      },
    );
    return unsubscribe;
  }, [previewMode, authReady, authUser, effectiveAccess.authorized]);

  // Admin-only real-time listeners for authorizedUsers & accessRequests
  useEffect(() => {
    if (previewMode) return;
    if (!authReady || !authUser || !isAdmin) {
      setAuthorizedUsers([]);
      setAccessRequests([]);
      setAdminListsLoading(false);
      return;
    }

    setAdminListsLoading(true);
    let usersReady = false;
    let requestsReady = false;
    const markDone = () => {
      if (usersReady && requestsReady) setAdminListsLoading(false);
    };

    const unsubUsers = subscribeAuthorizedUsers(
      (list) => {
        setAuthorizedUsers(list);
        usersReady = true;
        markDone();
      },
      (err) => {
        usersReady = true;
        markDone();
        console.error('subscribeAuthorizedUsers error:', err);
      },
    );

    const unsubRequests = subscribeAccessRequests(
      (list) => {
        setAccessRequests(list);
        requestsReady = true;
        markDone();
      },
      (err) => {
        requestsReady = true;
        markDone();
        console.error('subscribeAccessRequests error:', err);
      },
    );

    return () => {
      unsubUsers();
      unsubRequests();
    };
  }, [previewMode, authReady, authUser, isAdmin]);

  // Admin & Supervisor-only real-time listener for 5S Feedback (Phản ánh)
  useEffect(() => {
    if (previewMode) return;
    if (!authReady || !authUser || !canViewFeedback) {
      setFeedbackRecords([]);
      setFeedbackLoading(false);
      return;
    }

    setFeedbackLoading(true);
    const unsubscribe = subscribeFeedbackRecords(
      (list) => {
        setFeedbackRecords(list);
        setFeedbackLoading(false);
      },
      (err) => {
        setFeedbackLoading(false);
        console.error('subscribeFeedbackRecords error:', err);
      },
    );
    return unsubscribe;
  }, [previewMode, authReady, authUser, canViewFeedback]);

  // Real-time listener for 5S Proposals (Kiến nghị):
  // Admin & Supervisor read all; other active accounts read only their own proposals
  useEffect(() => {
    if (previewMode) return;
    if (!authReady || !authUser || !effectiveAccess.authorized) {
      setProposalRecords([]);
      setProposalLoading(false);
      return;
    }

    setProposalLoading(true);
    const unsubscribe = subscribeProposalRecords(
      (list) => {
        setProposalRecords(list);
        setProposalLoading(false);
      },
      (err) => {
        setProposalLoading(false);
        console.error('subscribeProposalRecords error:', err);
      },
      canManageProposals,
      authUser.uid,
    );
    return unsubscribe;
  }, [previewMode, authReady, authUser, effectiveAccess.authorized, canManageProposals]);

  // Load Department Head email settings for any active authorized user
  useEffect(() => {
    if (previewMode || !authReady || !authUser || !effectiveAccess.authorized) {
      if (!previewMode) {
        setFeedbackEmailSettings(DEFAULT_FEEDBACK_EMAIL_SETTINGS);
      }
      return;
    }

    let cancelled = false;
    void fetchFeedbackEmailSettingsOnce()
      .then((settings) => {
        if (!cancelled) {
          setFeedbackEmailSettings(settings);
        }
      })
      .catch(() => {
        // Fallback to default email settings (vutha@case-smq.vn)
      });
    return () => {
      cancelled = true;
    };
  }, [previewMode, authReady, authUser, effectiveAccess.authorized]);

  // Redirect away from restricted tabs if role is downgraded
  useEffect(() => {
    if (activeTab === 'access' && !isAdmin) {
      setActiveTab('dashboard');
    } else if (activeTab === 'feedback' && !canSubmitFeedback) {
      setActiveTab('dashboard');
    } else if (activeTab === 'proposal' && !canSubmitProposal) {
      setActiveTab('dashboard');
    }
  }, [activeTab, isAdmin, canSubmitFeedback, canSubmitProposal]);

  // Persist every 5S state change to localStorage
  useEffect(() => {
    saveFiveSState(state);
  }, [state]);

  // Clear pending debounced personnel timers on unmount
  useEffect(() => {
    const timers = personnelSyncTimersRef.current;
    return () => {
      Object.values(timers).forEach((t) => clearTimeout(t));
    };
  }, []);

  const refreshCloudBackups = useCallback(async () => {
    if (previewMode) return;
    if (!authUser || !effectiveAccess.authorized) return;
    setBackupsLoading(true);
    try {
      const list = await fetchCloudBackups(20);
      setCloudBackups(list);
    } catch {
      // Non-blocking if user hasn't created any backups yet
    } finally {
      setBackupsLoading(false);
    }
  }, [previewMode, authUser, effectiveAccess.authorized]);

  // Initial Firestore hydration of shared 5S workspace & backups upon authorized login
  useEffect(() => {
    if (previewMode) {
      cloudHydratedRef.current = true;
      return;
    }
    if (!authReady || !authUser || !effectiveAccess.authorized) {
      cloudHydratedRef.current = false;
      setCloudBackups([]);
      return;
    }
    if (cloudHydratedRef.current) return;

    let cancelled = false;
    cloudHydratedRef.current = true;

    const hydrate = async () => {
      setCloudSyncBusy(true);
      try {
        const [cloudDocs, backups, reviews, photos] = await Promise.all([
          fetchFiveSWorkspaceOnce(),
          fetchCloudBackups(20).catch(() => [] as CloudBackupSnapshot[]),
          canEvaluate
            ? fetchEvidenceReviewsOnce().catch(() => ({}))
            : Promise.resolve({}),
          fetchEvidencePhotosOnce().catch(() => ({})),
        ]);
        if (cancelled) return;
        setCloudBackups(backups);

        if (Object.keys(cloudDocs.areas).length > 0) {
          const baseLocal = canEvaluate
            ? stateRef.current
            : stripStateEvidenceEvaluation(stateRef.current);
          const merged = sanitizeFiveSState(
            cloudDocumentsToState(cloudDocs, baseLocal, canEvaluate ? reviews : {}, photos),
          );
          setState(canEvaluate ? merged : stripStateEvidenceEvaluation(merged));
          setLastCloudSyncAt(new Date().toISOString());
        } else if (canAdminCatalog) {
          // First-time cloud seed: upload existing local data so no local edits are lost
          await pushFullWorkspaceToCloud(stateRef.current, authUser.uid);
          if (!cancelled) {
            setLastCloudSyncAt(new Date().toISOString());
          }
        }
      } catch {
        // Keep localStorage workspace usable even if initial cloud sync hits a transient error
      } finally {
        if (!cancelled) {
          setCloudSyncBusy(false);
        }
      }
    };

    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [previewMode, authReady, authUser, effectiveAccess.authorized, canAdminCatalog, canEvaluate]);

  // Live sync for uploaded 5S evidence photos across mobile and desktop clients
  useEffect(() => {
    if (previewMode || !authReady || !authUser || !effectiveAccess.authorized) return;
    const unsubscribe = subscribeEvidencePhotos(
      (photos) => {
        if (Object.keys(photos).length === 0) return;
        setState((prev) => mergeEvidencePhotosIntoState(prev, photos));
      },
      (err) => {
        console.error('subscribeEvidencePhotos error:', err);
      },
    );
    return unsubscribe;
  }, [previewMode, authReady, authUser, effectiveAccess.authorized]);

  // Keep selectedAreaId valid if areas change
  useEffect(() => {
    if (state.areas.length > 0 && !state.areas.some((a) => a.id === selectedAreaId)) {
      setSelectedAreaId(state.areas[0].id);
    }
  }, [state.areas, selectedAreaId]);

  const visibleState = useMemo(
    () => (canEvaluate ? state : stripStateEvidenceEvaluation(state)),
    [canEvaluate, state],
  );

  const systemStats = useMemo(
    () => computeSystemCompliance(visibleState, monthKey),
    [visibleState, monthKey],
  );

  const pendingRequestCount = useMemo(
    () => accessRequests.filter((r) => r.status === 'pending').length,
    [accessRequests],
  );

  const openFeedbackCount = useMemo(
    () => feedbackRecords.filter((f) => f.status !== 'resolved').length,
    [feedbackRecords],
  );

  const pendingProposalCount = useMemo(
    () => proposalRecords.filter((p) => p.status === 'submitted' || p.status === 'reviewing').length,
    [proposalRecords],
  );

  // Auth handlers
  const handleAppSignIn = async () => {
    setIsAppSigningIn(true);
    setAppAuthError('');
    try {
      const result = await signInForAppAccess();
      if (result.redirected) {
        return;
      }
      if (result.user) {
        setAuthUser(result.user);
        setAuthRevision((v) => v + 1);
      }
      if (result.accessToken) {
        setNeedsGoogleAuth(false);
      }
    } catch (err) {
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      setAppAuthError(formatFirebaseAuthError(err, host));
    } finally {
      setIsAppSigningIn(false);
    }
  };

  const handleEmailSignIn = async (email: string, password: string) => {
    setAppAuthError('');
    try {
      const user = await signInWithEmailPassword(email, password);
      setAuthUser(user);
      setAuthRevision((v) => v + 1);
    } catch (err) {
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      throw new Error(formatFirebaseAuthError(err, host));
    }
  };

  const handleRegisterEmail = async (input: ValidatedRegistration) => {
    setAppAuthError('');
    try {
      const draft: AccessRequestInput = {
        displayName: input.displayName,
        department: input.department,
        reason: input.reason,
      };
      setPendingRegDraft(draft);
      try {
        window.sessionStorage.setItem('5s_oad_pending_reg_draft', JSON.stringify(draft));
      } catch {
        // Ignore storage quota errors
      }
      const user = await registerWithEmailPassword(input.email, input.password, input.displayName);
      setAuthUser(user);
      setAuthRevision((v) => v + 1);
    } catch (err) {
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      throw new Error(formatFirebaseAuthError(err, host));
    }
  };

  const handleSendPasswordReset = async (email: string) => {
    try {
      await sendPasswordReset(email);
    } catch (err) {
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      throw new Error(formatFirebaseAuthError(err, host));
    }
  };

  const handleResendVerification = async () => {
    try {
      await resendVerificationEmail();
    } catch (err) {
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      throw new Error(formatFirebaseAuthError(err, host));
    }
  };

  const handleRecheckVerification = async (): Promise<boolean> => {
    try {
      const refreshed = await reloadAuthUser();
      setAuthUser(refreshed);
      setAuthRevision((v) => v + 1);
      return Boolean(refreshed?.emailVerified);
    } catch (err) {
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      throw new Error(formatFirebaseAuthError(err, host));
    }
  };

  const handleSignOut = async () => {
    if (previewMode) {
      setPreviewMode(false);
      setAuthReady(true);
      setOwnAuthLoaded(true);
      setAuthUser(null);
      return;
    }
    await logout();
    setAuthUser(null);
    setAuthRevision((v) => v + 1);
    setOwnAuthDoc(null);
    setOwnAccessRequest(null);
    setPendingRegDraft(null);
    try {
      window.sessionStorage.removeItem('5s_oad_pending_reg_draft');
    } catch {
      // Ignore storage errors
    }
    setNeedsGoogleAuth(true);
    setGoogleAuthError('');
    setAppAuthError('');
    setActiveTab('dashboard');
  };

  const handleRecheckAccess = async () => {
    if (!authUser?.email) return;
    setAppAuthError('');
    const refreshed = await reloadAuthUser();
    if (refreshed) {
      setAuthUser(refreshed);
      setAuthRevision((v) => v + 1);
    }
    const fresh = await fetchOwnAuthorizationOnce(authUser.email);
    setOwnAuthDoc(fresh);
  };

  const handleSubmitAccessRequest = async (input: AccessRequestInput) => {
    if (!authUser?.uid || !authUser.email) return;
    await submitOwnAccessRequest(authUser.uid, authUser.email, input);
    setPendingRegDraft(null);
    try {
      window.sessionStorage.removeItem('5s_oad_pending_reg_draft');
    } catch {
      // Ignore storage errors
    }
  };

  // Google Sheets reconnect handler
  const handleGoogleLogin = async () => {
    setIsGoogleLoggingIn(true);
    setGoogleAuthError('');
    try {
      const result = await googleSignIn();
      setAuthUser(result.user);
      setAuthRevision((v) => v + 1);
      setNeedsGoogleAuth(false);
    } catch (err) {
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      setGoogleAuthError(formatFirebaseAuthError(err, host));
    } finally {
      setIsGoogleLoggingIn(false);
    }
  };

  // Admin RBAC CRUD handlers
  const handleSaveAuthorizedUser = async (input: AuthorizedUserInput) => {
    const normalizedRoles = normalizeRoles(input.roles, input.role);
    const primaryRole = getPrimaryRole(normalizedRoles);
    const assignedAreaIds = normalizedRoles.includes('auditor') ? input.assignedAreaIds ?? [] : [];
    const normalizedInput: AuthorizedUserInput = {
      ...input,
      role: primaryRole,
      roles: normalizedRoles,
      assignedAreaIds,
    };

    if (previewMode) {
      const email = normalizeEmail(input.email);
      const id = emailToDocId(email);
      const now = new Date().toISOString();
      setAuthorizedUsers((prev) => {
        const exists = prev.some((u) => u.id === id);
        if (exists) {
          return prev.map((u) =>
            u.id === id
              ? {
                  ...u,
                  ...normalizedInput,
                  email,
                  role: primaryRole,
                  roles: normalizedRoles,
                  assignedAreaIds,
                  updatedAt: now,
                }
              : u,
          );
        }
        return [
          {
            id,
            ...normalizedInput,
            email,
            role: primaryRole,
            roles: normalizedRoles,
            assignedAreaIds,
            grantedBy: 'preview-admin',
            createdAt: now,
            updatedAt: now,
          },
          ...prev,
        ];
      });
      return;
    }
    if (!authUser?.uid) return;
    await createOrUpdateAuthorizedUser(normalizedInput, authUser.uid);
  };

  const handleUpdateAuthorizedUser = async (
    email: string,
    updates: Pick<
      AuthorizedUserInput,
      'displayName' | 'department' | 'role' | 'roles' | 'status' | 'note' | 'assignedAreaIds'
    >,
  ) => {
    const normalizedRoles = normalizeRoles(updates.roles, updates.role);
    const primaryRole = getPrimaryRole(normalizedRoles);
    const assignedAreaIds = normalizedRoles.includes('auditor')
      ? updates.assignedAreaIds ?? []
      : [];
    const normalizedUpdates = {
      ...updates,
      role: primaryRole,
      roles: normalizedRoles,
      assignedAreaIds,
    };

    if (previewMode) {
      const id = emailToDocId(email);
      const now = new Date().toISOString();
      setAuthorizedUsers((prev) =>
        prev.map((u) =>
          u.id === id ? { ...u, ...normalizedUpdates, updatedAt: now } : u,
        ),
      );
      return;
    }
    await updateAuthorizedUserFields(email, normalizedUpdates);
  };

  const handleDeleteAuthorizedUser = async (email: string) => {
    if (previewMode) {
      const id = emailToDocId(email);
      setAuthorizedUsers((prev) => prev.filter((u) => u.id !== id));
      return;
    }
    await deleteAuthorizedUserRecord(email);
  };

  const handleReviewAccessRequest = async (
    req: AccessRequestRecord,
    decision: Exclude<RequestStatus, 'pending'>,
    roles: UserRole[],
    assignedAreaIds: string[],
  ) => {
    const normalizedRoles = normalizeRoles(roles, roles[0] ?? 'auditor');
    const primaryRole = getPrimaryRole(normalizedRoles);
    const safeAreas = normalizedRoles.includes('auditor') ? assignedAreaIds : [];

    if (previewMode) {
      const now = new Date().toISOString();
      setAccessRequests((prev) =>
        prev.map((item) => (item.id === req.id ? { ...item, status: decision, updatedAt: now } : item)),
      );
      if (decision === 'approved') {
        await handleSaveAuthorizedUser({
          email: req.email,
          displayName: req.displayName,
          department: req.department,
          role: primaryRole,
          roles: normalizedRoles,
          status: 'active',
          note: req.reason || 'Phê duyệt từ yêu cầu đăng nhập',
          assignedAreaIds: safeAreas,
        });
      }
      return;
    }
    if (!authUser?.uid) return;
    await reviewAccessRequest(req, decision, normalizedRoles, authUser.uid, safeAreas);
  };

  const handleDeleteAccessRequest = async (requestId: string) => {
    if (previewMode) {
      setAccessRequests((prev) => prev.filter((r) => r.id !== requestId));
      return;
    }
    await deleteAccessRequestRecord(requestId);
  };

  // 5S Feedback handlers: any active account may create & compose email;
  // viewing/updating/deleting/configuring email settings remain strictly Admin & Supervisor only.
  const handleCreateFeedback = async (input: FeedbackInput): Promise<FeedbackRecord> => {
    if (!canSubmitFeedback) {
      throw new Error('Tài khoản chưa được cấp quyền gửi phản ánh 5S.');
    }
    const actorUid = previewMode
      ? isAdmin
        ? 'preview-admin'
        : isSupervisorOnly
          ? 'preview-supervisor'
          : isScopedAuditor
            ? 'preview-auditor'
            : 'preview-viewer'
      : authUser?.uid;
    if (!actorUid) {
      throw new Error('Phiên đăng nhập không hợp lệ.');
    }
    const reporterName = effectiveAccess.displayName || authUser?.displayName || 'Nhân sự 5S';
    const sanitizedInput: FeedbackInput = canViewFeedback
      ? input
      : {
          ...input,
          status: 'open',
          resolutionNote: '',
        };

    if (previewMode) {
      const now = new Date().toISOString();
      const created: FeedbackRecord = {
        id: `fb_${Date.now()}`,
        ...sanitizedInput,
        reporterId: actorUid,
        reporterName,
        updatedBy: actorUid,
        createdAt: now,
        updatedAt: now,
      };
      if (canViewFeedback) {
        setFeedbackRecords((prev) => [created, ...prev]);
      }
      return created;
    }

    const createdId = await createFeedbackRecord(sanitizedInput, actorUid, reporterName);
    const now = new Date().toISOString();
    return {
      id: createdId,
      ...sanitizedInput,
      reporterId: actorUid,
      reporterName,
      updatedBy: actorUid,
      createdAt: now,
      updatedAt: now,
    };
  };

  const handleUpdateFeedback = async (feedbackId: string, input: FeedbackInput) => {
    if (!canViewFeedback) return;
    const actorUid = previewMode
      ? isAdmin
        ? 'preview-admin'
        : 'preview-supervisor'
      : authUser?.uid;
    if (!actorUid) return;

    if (previewMode) {
      const now = new Date().toISOString();
      setFeedbackRecords((prev) =>
        prev.map((item) =>
          item.id === feedbackId
            ? { ...item, ...input, updatedBy: actorUid, updatedAt: now }
            : item,
        ),
      );
      return;
    }
    await updateFeedbackRecord(feedbackId, input, actorUid);
  };

  const handleDeleteFeedback = async (feedbackId: string) => {
    if (!canViewFeedback) return;
    if (previewMode) {
      setFeedbackRecords((prev) => prev.filter((item) => item.id !== feedbackId));
      return;
    }
    await deleteFeedbackRecord(feedbackId);
  };

  const handleSaveFeedbackEmailSettings = async (
    input: Pick<FeedbackEmailSettings, 'departmentHeadName' | 'departmentHeadEmail' | 'ccEmails'>,
  ) => {
    if (!canViewFeedback) {
      throw new Error('Chỉ Quản trị viên và Giám sát mới có quyền cấu hình email Trưởng phòng.');
    }
    const actorUid = previewMode
      ? isAdmin
        ? 'preview-admin'
        : 'preview-supervisor'
      : authUser?.uid;
    if (!actorUid) return;

    const now = new Date().toISOString();
    if (!previewMode) {
      await saveFeedbackEmailSettings(input, actorUid);
    }
    setFeedbackEmailSettings({
      ...input,
      updatedBy: actorUid,
      updatedAt: now,
    });
  };

  // 5S Proposals (Kiến nghị) handlers
  const handleCreateProposal = async (input: ProposalInput): Promise<ProposalRecord> => {
    if (!canSubmitProposal) {
      throw new Error('Tài khoản chưa được cấp quyền gửi kiến nghị 5S.');
    }
    const actorUid = previewMode
      ? isAdmin
        ? 'preview-admin'
        : isSupervisorOnly
          ? 'preview-supervisor'
          : isScopedAuditor
            ? 'preview-auditor'
            : 'preview-viewer'
      : authUser?.uid;
    if (!actorUid) {
      throw new Error('Phiên đăng nhập không hợp lệ.');
    }
    const proposerName = effectiveAccess.displayName || authUser?.displayName || 'Nhân sự 5S';
    const sanitizedInput: ProposalInput = canManageProposals
      ? input
      : {
          ...input,
          status: 'submitted',
          reviewNote: '',
        };

    if (previewMode) {
      const now = new Date().toISOString();
      const created: ProposalRecord = {
        id: `prop_${Date.now()}`,
        ...sanitizedInput,
        proposerId: actorUid,
        proposerName,
        updatedBy: actorUid,
        createdAt: now,
        updatedAt: now,
      };
      setProposalRecords((prev) => [created, ...prev]);
      return created;
    }

    const createdId = await createProposalRecord(sanitizedInput, actorUid, proposerName);
    const now = new Date().toISOString();
    return {
      id: createdId,
      ...sanitizedInput,
      proposerId: actorUid,
      proposerName,
      updatedBy: actorUid,
      createdAt: now,
      updatedAt: now,
    };
  };

  const handleUpdateProposal = async (proposalId: string, input: ProposalInput) => {
    if (!canManageProposals) return;
    const actorUid = previewMode
      ? isAdmin
        ? 'preview-admin'
        : 'preview-supervisor'
      : authUser?.uid;
    if (!actorUid) return;

    if (previewMode) {
      const now = new Date().toISOString();
      setProposalRecords((prev) =>
        prev.map((item) =>
          item.id === proposalId
            ? { ...item, ...input, updatedBy: actorUid, updatedAt: now }
            : item,
        ),
      );
      return;
    }
    await updateProposalRecord(proposalId, input, actorUid);
  };

  const handleDeleteProposal = async (proposalId: string) => {
    if (!canManageProposals) return;
    if (previewMode) {
      setProposalRecords((prev) => prev.filter((item) => item.id !== proposalId));
      return;
    }
    await deleteProposalRecord(proposalId);
  };

  // Cloud sync & backup handlers (Admin-only)
  const handleSyncNowToCloud = async () => {
    if (!canAdminCatalog) return;
    setCloudSyncBusy(true);
    try {
      if (!previewMode && authUser?.uid) {
        await pushFullWorkspaceToCloud(stateRef.current, authUser.uid);
      }
      setLastCloudSyncAt(new Date().toISOString());
    } finally {
      setCloudSyncBusy(false);
    }
  };

  const handleCreateCloudBackup = async (label: string) => {
    if (!canAdminCatalog) return;
    if (previewMode) {
      const payload = buildCloudBackupPayload(
        stateRef.current,
        monthKey,
        label,
        'preview-admin',
        effectiveAccess.displayName || 'Quản trị hệ thống 5S',
      );
      const snapshot: CloudBackupSnapshot = {
        id: `backup_${Date.now()}`,
        ...payload,
        createdAt: new Date().toISOString(),
      };
      setCloudBackups((prev) => [snapshot, ...prev]);
      setLastCloudSyncAt(new Date().toISOString());
      return;
    }
    if (!authUser?.uid) return;
    setCloudSyncBusy(true);
    try {
      await pushFullWorkspaceToCloud(stateRef.current, authUser.uid);
      const created = await createCloudBackupSnapshot(
        stateRef.current,
        monthKey,
        label,
        authUser.uid,
        effectiveAccess.displayName || authUser.displayName || 'Quản trị viên 5S',
      );
      setCloudBackups((prev) => [created, ...prev]);
      setLastCloudSyncAt(new Date().toISOString());
    } finally {
      setCloudSyncBusy(false);
    }
  };

  const handleRestoreCloudBackup = async (backup: CloudBackupSnapshot) => {
    if (!canAdminCatalog) return;
    const restored = sanitizeFiveSState(restoreStateFromBackup(backup, stateRef.current));
    setState(restored);
    if (restored.areas.length > 0) {
      setSelectedAreaId(restored.areas[0].id);
    }
    if (!previewMode && authUser?.uid) {
      setCloudSyncBusy(true);
      try {
        await pushFullWorkspaceToCloud(restored, authUser.uid);
        setLastCloudSyncAt(new Date().toISOString());
      } finally {
        setCloudSyncBusy(false);
      }
    } else {
      setLastCloudSyncAt(new Date().toISOString());
    }
  };

  const handleDeleteCloudBackup = async (backupId: string) => {
    if (!canAdminCatalog) return;
    if (previewMode) {
      setCloudBackups((prev) => prev.filter((b) => b.id !== backupId));
      return;
    }
    await deleteCloudBackupSnapshot(backupId);
    setCloudBackups((prev) => prev.filter((b) => b.id !== backupId));
  };

  // 5S Workspace mutation handlers (strictly guarded by scoped RBAC & synced to Firestore)
  const handleToggleCheck = (areaId: string, itemId: string, day: number) => {
    if (!canEditArea(areaId)) return;
    const storageKey = createStorageKey(monthKey, areaId);
    const dayStr = String(day);
    const nowIso = new Date().toISOString();

    const prev = stateRef.current;
    const prevAreaChecks = prev.checks[storageKey] ?? {};
    const prevItemChecks = prevAreaChecks[itemId] ?? {};
    const nextValue = !prevItemChecks[dayStr];
    const nextItemChecks = { ...prevItemChecks, [dayStr]: nextValue };

    const nextState: FiveSState = {
      ...prev,
      checks: {
        ...prev.checks,
        [storageKey]: {
          ...prevAreaChecks,
          [itemId]: nextItemChecks,
        },
      },
      archiveMeta: {
        ...prev.archiveMeta,
        [storageKey]: { updatedAt: nowIso },
      },
    };
    setState(nextState);

    if (!previewMode && authUser?.uid) {
      void upsertCloudMonthlyRecord(nextState, monthKey, areaId, authUser.uid, canEditPersonnel)
        .then(() => setLastCloudSyncAt(new Date().toISOString()))
        .catch(() => {
          // Non-blocking background sync
        });
    }
  };

  const handleUpdatePersonnel = (areaId: string, personnel: PersonnelMeta) => {
    if (!canEditPersonnel) return;
    const storageKey = createStorageKey(monthKey, areaId);
    const nextState: FiveSState = {
      ...stateRef.current,
      personnel: {
        ...stateRef.current.personnel,
        [storageKey]: personnel,
      },
    };
    setState(nextState);

    if (!previewMode && authUser?.uid) {
      const uid = authUser.uid;
      const prevTimer = personnelSyncTimersRef.current[storageKey];
      if (prevTimer) clearTimeout(prevTimer);
      personnelSyncTimersRef.current[storageKey] = setTimeout(() => {
        void upsertCloudMonthlyRecord(stateRef.current, monthKey, areaId, uid, true)
          .then(() => setLastCloudSyncAt(new Date().toISOString()))
          .catch(() => {
            // Non-blocking debounced sync
          });
      }, 1000);
    }
  };

  const handleSaveArea = (
    data: { code: string; name: string; department: string; supervisor: string },
    editingId?: string,
  ) => {
    if (!canAdminCatalog) return;
    let savedArea: Area;
    if (editingId) {
      savedArea = { id: editingId, ...data };
      setState((prev) => ({
        ...prev,
        areas: sortAreasByCode(
          prev.areas.map((a) => (a.id === editingId ? { ...a, ...data } : a)),
        ),
      }));
    } else {
      savedArea = {
        id: `area-${Date.now()}`,
        ...data,
      };
      setState((prev) => ({
        ...prev,
        areas: sortAreasByCode([...prev.areas, savedArea]),
      }));
      setSelectedAreaId(savedArea.id);
    }

    if (!previewMode && authUser?.uid) {
      void upsertCloudArea(savedArea, authUser.uid)
        .then(() => setLastCloudSyncAt(new Date().toISOString()))
        .catch(() => {
          // Non-blocking background sync
        });
    }
  };

  const handleDeleteArea = (areaId: string) => {
    if (!canAdminCatalog) return;
    const removedItemIds = stateRef.current.items
      .filter((i) => i.areaId === areaId)
      .map((i) => i.id);
    setState((prev) => ({
      ...prev,
      areas: prev.areas.filter((a) => a.id !== areaId),
      items: prev.items.filter((i) => i.areaId !== areaId),
    }));

    if (!previewMode && authUser?.uid) {
      void deleteCloudAreaAndItems(areaId, removedItemIds)
        .then(() => setLastCloudSyncAt(new Date().toISOString()))
        .catch(() => {
          // Non-blocking background sync
        });
    }
  };

  const handleSaveItem = (
    data: { areaId: string; frequency: Frequency; equipment: string; assignee: string },
    editingId?: string,
  ) => {
    if (!canAdminCatalog) return;
    let savedItem: ChecklistItem;
    if (editingId) {
      savedItem = { id: editingId, ...data };
      setState((prev) => ({
        ...prev,
        items: prev.items.map((item) => (item.id === editingId ? { ...item, ...data } : item)),
      }));
    } else {
      savedItem = {
        id: `item-${Date.now()}`,
        ...data,
      };
      setState((prev) => ({
        ...prev,
        items: [...prev.items, savedItem],
      }));
    }

    if (!previewMode && authUser?.uid) {
      void upsertCloudItem(savedItem, authUser.uid)
        .then(() => setLastCloudSyncAt(new Date().toISOString()))
        .catch(() => {
          // Non-blocking background sync
        });
    }
  };

  const handleDeleteItem = (itemId: string) => {
    if (!canAdminCatalog) return;
    setState((prev) => ({
      ...prev,
      items: prev.items.filter((i) => i.id !== itemId),
    }));

    if (!previewMode && authUser?.uid) {
      void deleteCloudItem(itemId)
        .then(() => setLastCloudSyncAt(new Date().toISOString()))
        .catch(() => {
          // Non-blocking background sync
        });
    }
  };

  const handleSaveEvidence = (entry: EvidenceEntry) => {
    if (!canUploadEvidenceForArea(entry.areaId)) return;
    const prevEntry = stateRef.current.evidence[entry.id];
    const safeEntry: EvidenceEntry = canEvaluate
      ? entry
      : {
          ...entry,
          confirmer: prevEntry?.confirmer ?? '',
          notes: prevEntry?.notes ?? '',
        };

    const nextState: FiveSState = {
      ...stateRef.current,
      evidence: {
        ...stateRef.current.evidence,
        [safeEntry.id]: safeEntry,
      },
    };
    setState(nextState);

    if (!previewMode && authUser?.uid) {
      const uid = authUser.uid;
      void Promise.all([
        upsertCloudMonthlyRecord(
          nextState,
          safeEntry.monthKey,
          safeEntry.areaId,
          uid,
          canEditPersonnel,
        ),
        upsertCloudEvidencePhotos(safeEntry, prevEntry, uid),
        canEvaluate && (safeEntry.confirmer || safeEntry.notes)
          ? upsertCloudEvidenceReview({
              monthKey: safeEntry.monthKey,
              areaId: safeEntry.areaId,
              confirmer: safeEntry.confirmer,
              notes: safeEntry.notes,
              uid,
            })
          : Promise.resolve(),
      ])
        .then(() => setLastCloudSyncAt(new Date().toISOString()))
        .catch(() => {
          // Non-blocking background sync
        });
    }
  };

  const handleSaveEvaluation = (params: {
    monthKey: string;
    areaId: string;
    confirmer: string;
    notes: string;
  }) => {
    if (!canEvaluate) return;
    const storageKey = createStorageKey(params.monthKey, params.areaId);
    const prevEntry = stateRef.current.evidence[storageKey];
    const nextEntry = buildEvidenceEntry({
      id: storageKey,
      monthKey: params.monthKey,
      areaId: params.areaId,
      categories: prevEntry
        ? normalizeEvidenceCategories(prevEntry)
        : {
            overview: createEmptyCategoryPhotos(),
            equipment: createEmptyCategoryPhotos(),
            infrastructure: createEmptyCategoryPhotos(),
          },
      capturedAt: prevEntry?.capturedAt ?? '',
      confirmer: params.confirmer,
      notes: params.notes,
    });

    const nextState: FiveSState = {
      ...stateRef.current,
      evidence: {
        ...stateRef.current.evidence,
        [storageKey]: nextEntry,
      },
    };
    setState(nextState);

    if (!previewMode && authUser?.uid) {
      void upsertCloudEvidenceReview({
        monthKey: params.monthKey,
        areaId: params.areaId,
        confirmer: params.confirmer,
        notes: params.notes,
        uid: authUser.uid,
      })
        .then(() => setLastCloudSyncAt(new Date().toISOString()))
        .catch(() => {
          // Non-blocking background sync
        });
    }
  };

  const handleImportStateGuarded = (nextState: FiveSState) => {
    if (!canAdminCatalog) return;
    const sanitized = sanitizeFiveSState(nextState);
    setState(sanitized);
    if (!previewMode && authUser?.uid) {
      void pushFullWorkspaceToCloud(sanitized, authUser.uid)
        .then(() => setLastCloudSyncAt(new Date().toISOString()))
        .catch(() => {
          // Non-blocking background sync
        });
    }
  };

  const handleResetDemo = () => {
    if (!canAdminCatalog) return;
    const fresh = resetFiveSState();
    setState(fresh);
    setMonthKey(DEFAULT_MONTH_KEY);
    setSelectedDay(DEFAULT_SELECTED_DAY);
    setSelectedAreaId(fresh.areas[0]?.id ?? '');
    if (!previewMode && authUser?.uid) {
      void pushFullWorkspaceToCloud(fresh, authUser.uid)
        .then(() => setLastCloudSyncAt(new Date().toISOString()))
        .catch(() => {
          // Non-blocking background sync
        });
    }
  };

  const openAddAreaModal = () => {
    if (!canAdminCatalog) return;
    setEditingArea(null);
    setAreaModalOpen(true);
  };

  const openEditAreaModal = (area: Area) => {
    if (!canAdminCatalog) return;
    setEditingArea(area);
    setAreaModalOpen(true);
  };

  const openAddItemModal = (areaId?: string) => {
    if (!canAdminCatalog) return;
    setEditingItem(null);
    setItemModalAreaId(areaId || selectedAreaId || state.areas[0]?.id || '');
    setItemModalOpen(true);
  };

  const openEditItemModal = (item: ChecklistItem) => {
    if (!canAdminCatalog) return;
    setEditingItem(item);
    setItemModalAreaId(item.areaId);
    setItemModalOpen(true);
  };

  // Gate the entire application behind Firebase Auth (Google / Email) & Firestore Authorization
  const isCheckingGate = !previewMode && (!authReady || (Boolean(authUser) && !ownAuthLoaded));
  if (!previewMode && (isCheckingGate || !effectiveAccess.authorized)) {
    return (
      <LoginGate
        loading={isCheckingGate}
        userEmail={authUser?.email ?? null}
        userDisplayName={authUser?.displayName ?? null}
        accessResult={effectiveAccess}
        ownRequest={ownAccessRequest}
        initialRequestDraft={pendingRegDraft}
        isSigningIn={isAppSigningIn}
        authError={appAuthError}
        onClearAuthError={() => setAppAuthError('')}
        onSignInGoogle={handleAppSignIn}
        onSignInEmail={handleEmailSignIn}
        onRegisterEmail={handleRegisterEmail}
        onSendPasswordReset={handleSendPasswordReset}
        onResendVerification={handleResendVerification}
        onRecheckVerification={handleRecheckVerification}
        onSignOut={handleSignOut}
        onRecheckAccess={handleRecheckAccess}
        onSubmitRequest={handleSubmitAccessRequest}
      />
    );
  }

  const currentTabInfo = TAB_TITLES[activeTab];
  const displayEmail = previewMode
    ? effectiveAccess.role === 'supervisor'
      ? 'le.hoang.nam@company.vn'
      : effectiveAccess.role === 'auditor'
        ? 'to.truong.5s@company.vn'
        : effectiveAccess.role === 'viewer'
          ? 'giam.sat.chatluong@company.vn'
          : BOOTSTRAPPED_ADMIN_EMAIL
    : authUser?.email ?? '';

  return (
    <div className="min-h-screen min-h-dvh flex bg-slate-50 text-slate-900 overflow-x-clip">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        selectedMonthLabel={formatMonthLabel(monthKey)}
        overallRate={systemStats.rate}
        areaCount={state.areas.length}
        itemCount={state.items.length}
        userName={effectiveAccess.displayName}
        userEmail={displayEmail}
        userRoles={effectiveAccess.roles}
        pendingRequestCount={pendingRequestCount}
        openFeedbackCount={openFeedbackCount}
        pendingProposalCount={pendingProposalCount}
        onSignOut={handleSignOut}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Workspace Top Bar: Breadcrumb on Left, Single Primary Action on Right */}
        <header className="no-print sticky top-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Mở thanh điều hướng"
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            >
              <Menu className="w-5 h-5" />
            </button>

            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 hidden sm:inline whitespace-nowrap">
                5S_OAD
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 truncate">
                {currentTabInfo.title}
              </span>
              <span className="text-slate-300 hidden md:inline" aria-hidden="true">
                ·
              </span>
              <span className="text-xs font-medium text-slate-500 hidden md:inline whitespace-nowrap">
                {currentTabInfo.sheet}
              </span>
            </nav>
          </div>

          <div className="flex items-center shrink-0">
            {activeTab === 'bhvs' ? (
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Printer className="w-3.5 h-3.5" />
                In phiếu BHVS 002/1
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveTab('bhvs')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                Mở phiếu BHVS 002/1
              </button>
            )}
          </div>
        </header>

        {/* Main Workspace Content */}
        <main className="flex-1 px-4 sm:px-8 py-6 sm:py-8 max-w-[1440px] w-full mx-auto">
          {!canEdit && (
            <div className="no-print mb-6 flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-700">
              <Eye className="h-4 w-4 shrink-0 text-teal-700" />
              <span>
                Tài khoản của bạn đang ở chế độ <strong>Chỉ xem báo cáo</strong>. Các thao tác chấm
                điểm và chỉnh sửa danh mục đã được khóa.
              </span>
            </div>
          )}

          {isScopedAuditor && (
            <div
              className={`no-print mb-6 flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs ${
                assignedAreaCodes.length > 0
                  ? 'border-teal-200 bg-teal-50/70 text-teal-950'
                  : 'border-amber-200 bg-amber-50 text-amber-950'
              }`}
            >
              <ClipboardCheck
                className={`h-4 w-4 shrink-0 ${
                  assignedAreaCodes.length > 0 ? 'text-teal-700' : 'text-amber-700'
                }`}
              />
              <span>
                <strong>Nhân sự thực hiện 5S</strong> ·{' '}
                {assignedAreaCodes.length > 0 ? (
                  <>
                    Phạm vi được phân công:{' '}
                    <strong className="font-mono">{assignedAreaCodes.join(', ')}</strong> (chỉ được
                    thao tác trên Phiếu theo dõi 5S và tải ảnh minh chứng thuộc phạm vi này; các mục
                    còn lại chỉ xem).
                  </>
                ) : (
                  <>
                    Tài khoản chưa được phân công khu vực 5S nào — hiện ở chế độ chỉ xem. Vui lòng
                    liên hệ Quản trị viên để gán khu vực phụ trách.
                  </>
                )}
              </span>
            </div>
          )}

          {isSupervisorOnly && (
            <div className="no-print mb-6 flex items-center gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-xs text-indigo-950">
              <ClipboardCheck className="h-4 w-4 shrink-0 text-indigo-700" />
              <span>
                <strong>{formatRolesLabel(effectiveAccess.roles, 'full')}</strong> · Bạn có quyền
                giám sát, ghi nhận &amp; theo dõi <strong>Phản ánh &amp; Kiến nghị 5S</strong>, cập nhật phiếu theo
                dõi 5S (BHVS 002/1), thông tin nhân sự phê duyệt (G2:L4) và ảnh minh chứng trên toàn
                bộ khu vực (danh mục DATA và phân quyền chỉ xem).
              </span>
            </div>
          )}

          {activeTab === 'dashboard' && (
            <DashboardView
              state={visibleState}
              monthKey={monthKey}
              selectedAreaId={selectedAreaId}
              selectedDay={selectedDay}
              canManageCatalog={canAdminCatalog}
              canEditArea={canEditArea}
              isScopedAuditor={isScopedAuditor}
              onChangeMonth={setMonthKey}
              onSelectArea={setSelectedAreaId}
              onChangeDay={setSelectedDay}
              onOpenBhvs={(areaId) => {
                setSelectedAreaId(areaId);
                setActiveTab('bhvs');
              }}
              onOpenAddArea={openAddAreaModal}
              onOpenAddItem={openAddItemModal}
            />
          )}

          {activeTab === 'bhvs' && (
            <BhvsSheetView
              state={visibleState}
              monthKey={monthKey}
              selectedAreaId={selectedAreaId}
              canManageCatalog={canAdminCatalog}
              canEditPersonnel={canEditPersonnel}
              canEvaluateEvidence={canEvaluate}
              canOperateArea={canEditArea}
              isScopedAuditor={isScopedAuditor}
              onChangeMonth={setMonthKey}
              onSelectArea={setSelectedAreaId}
              onToggleCheck={handleToggleCheck}
              onUpdatePersonnel={handleUpdatePersonnel}
              onGoToEvidence={() => setActiveTab('evidence')}
              onGoToData={() => setActiveTab('data')}
            />
          )}

          {activeTab === 'data' && (
            <DataCatalogView
              state={visibleState}
              selectedAreaId={selectedAreaId}
              canManageCatalog={canAdminCatalog}
              onSelectArea={setSelectedAreaId}
              onAddArea={openAddAreaModal}
              onEditArea={openEditAreaModal}
              onDeleteArea={handleDeleteArea}
              onAddItem={openAddItemModal}
              onEditItem={openEditItemModal}
              onDeleteItem={handleDeleteItem}
            />
          )}

          {activeTab === 'evidence' && (
            <EvidenceView
              state={visibleState}
              monthKey={monthKey}
              selectedAreaId={selectedAreaId}
              canEditArea={canUploadEvidenceForArea}
              canEvaluateEvidence={canEvaluate}
              isScopedAuditor={isScopedAuditor}
              onChangeMonth={setMonthKey}
              onSelectArea={setSelectedAreaId}
              onSaveEvidence={handleSaveEvidence}
              onSaveEvaluation={handleSaveEvaluation}
              onOpenBhvs={(areaId) => {
                setSelectedAreaId(areaId);
                setActiveTab('bhvs');
              }}
            />
          )}

          {activeTab === 'feedback' && canSubmitFeedback && (
            <FeedbackView
              areas={state.areas}
              records={canViewFeedback ? feedbackRecords : []}
              loading={canViewFeedback ? feedbackLoading : false}
              isAdmin={isAdmin}
              canViewContent={canViewFeedback}
              canCreate={canSubmitFeedback}
              currentUserUid={
                previewMode
                  ? isAdmin
                    ? 'preview-admin'
                    : isSupervisorOnly
                      ? 'preview-supervisor'
                      : isScopedAuditor
                        ? 'preview-auditor'
                        : 'preview-viewer'
                  : authUser?.uid ?? ''
              }
              currentUserName={effectiveAccess.displayName || authUser?.displayName || 'Nhân sự 5S'}
              emailSettings={feedbackEmailSettings}
              onCreate={handleCreateFeedback}
              onUpdate={handleUpdateFeedback}
              onDelete={handleDeleteFeedback}
              onSaveEmailSettings={handleSaveFeedbackEmailSettings}
            />
          )}

          {activeTab === 'proposal' && canSubmitProposal && (
            <ProposalView
              areas={state.areas}
              records={proposalRecords}
              loading={proposalLoading}
              isAdmin={isAdmin}
              canManageProposals={canManageProposals}
              canCreate={canSubmitProposal}
              currentUserUid={
                previewMode
                  ? isAdmin
                    ? 'preview-admin'
                    : isSupervisorOnly
                      ? 'preview-supervisor'
                      : isScopedAuditor
                        ? 'preview-auditor'
                        : 'preview-viewer'
                  : authUser?.uid ?? ''
              }
              currentUserName={effectiveAccess.displayName || authUser?.displayName || 'Nhân sự 5S'}
              emailSettings={feedbackEmailSettings}
              onCreate={handleCreateProposal}
              onUpdate={handleUpdateProposal}
              onDelete={handleDeleteProposal}
              onSaveEmailSettings={handleSaveFeedbackEmailSettings}
            />
          )}

          {activeTab === 'archive' && (
            <ArchiveView
              state={visibleState}
              monthKey={monthKey}
              selectedAreaId={selectedAreaId}
              canEdit={canAdminCatalog}
              isAdmin={isAdmin}
              cloudSyncBusy={cloudSyncBusy}
              lastCloudSyncAt={lastCloudSyncAt}
              cloudBackups={cloudBackups}
              backupsLoading={backupsLoading}
              onChangeMonth={setMonthKey}
              onSelectArea={setSelectedAreaId}
              onImportState={handleImportStateGuarded}
              onResetDemo={handleResetDemo}
              onSyncNowToCloud={handleSyncNowToCloud}
              onCreateCloudBackup={handleCreateCloudBackup}
              onRestoreCloudBackup={handleRestoreCloudBackup}
              onDeleteCloudBackup={handleDeleteCloudBackup}
              onRefreshCloudBackups={refreshCloudBackups}
            />
          )}

          {activeTab === 'sheets' && (
            <GoogleSheetsView
              state={visibleState}
              monthKey={monthKey}
              selectedAreaId={selectedAreaId}
              canManageCatalog={canAdminCatalog}
              user={authUser}
              needsAuth={needsGoogleAuth}
              isLoggingIn={isGoogleLoggingIn}
              authError={googleAuthError}
              onLogin={handleGoogleLogin}
              onLogout={handleSignOut}
              onAuthExpired={() => setNeedsGoogleAuth(true)}
              onImportState={handleImportStateGuarded}
            />
          )}

          {activeTab === 'access' && isAdmin && (
            <AccessControlView
              currentUserEmail={displayEmail}
              areas={state.areas}
              authorizedUsers={authorizedUsers}
              accessRequests={accessRequests}
              loading={adminListsLoading}
              isPreviewMode={previewMode}
              onSaveUser={handleSaveAuthorizedUser}
              onUpdateUser={handleUpdateAuthorizedUser}
              onDeleteUser={handleDeleteAuthorizedUser}
              onReviewRequest={handleReviewAccessRequest}
              onDeleteRequest={handleDeleteAccessRequest}
            />
          )}

          {activeTab === 'guide' && (
            <SopGuideView
              onNavigate={setActiveTab}
              isAdmin={isAdmin}
              canViewFeedback={canViewFeedback}
              canManageProposals={canManageProposals}
            />
          )}
        </main>
      </div>

      {/* Shared Accessible Modals */}
      <AreaModal
        open={areaModalOpen}
        editingArea={editingArea}
        existingAreas={state.areas}
        onClose={() => setAreaModalOpen(false)}
        onSave={handleSaveArea}
      />

      <ItemModal
        open={itemModalOpen}
        areas={state.areas}
        defaultAreaId={itemModalAreaId}
        editingItem={editingItem}
        onClose={() => setItemModalOpen(false)}
        onSave={handleSaveItem}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <FiveSWorkspace />
    </ErrorBoundary>
  );
}
