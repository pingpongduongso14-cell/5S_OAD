import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  initializeFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  Area,
  ChecklistItem,
  EvidenceCategoryId,
  EvidenceCategoryPhotoDoc,
  EvidenceEntry,
  EvidenceReviewEntry,
  FiveSState,
} from '../types/fiveS';
import {
  buildCloudBackupPayload,
  extractEvidencePhotoPayloads,
  extractEvidenceReviewPayloads,
  sanitizeAreaPayload,
  sanitizeChecksMap,
  sanitizeDocId,
  sanitizeEvidenceImageValue,
  sanitizeEvidenceMetaPayload,
  sanitizeEvidencePhotoPayload,
  sanitizeEvidenceReviewPayload,
  sanitizeItemPayload,
  sanitizePersonnelPayload,
  stateToCloudDocuments,
  toFirestoreEvidencePhotoId,
  toFirestoreRecordId,
  type CloudAreaPayload,
  type CloudBackupSnapshot,
  type CloudItemPayload,
  type CloudMonthlyRecordPayload,
  type CloudWorkspaceDocuments,
} from './cloudSyncLogic';
import { EVIDENCE_CATEGORY_IDS, normalizeEvidenceCategories } from './evidenceLogic';
import { createStorageKey } from './fiveSLogic';
import { app, auth } from './googleAuth';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  emailToDocId,
  getPrimaryRole,
  normalizeEmail,
  normalizeRoles,
  sanitizeAssignedAreaIds,
  type AccessRequestInput,
  type AccessRequestRecord,
  type AuthorizedUserInput,
  type AuthorizedUserRecord,
  type RequestStatus,
  type UserRole,
} from './rbacLogic';
import {
  DEFAULT_FEEDBACK_EMAIL_SETTINGS,
  MAX_AREA_CODE_LENGTH,
  MAX_AREA_NAME_LENGTH,
  MAX_CC_EMAILS_LENGTH,
  MAX_DEPT_HEAD_NAME_LENGTH,
  MAX_DESCRIPTION_LENGTH,
  MAX_EMAIL_LENGTH,
  MAX_FLOOR_LENGTH,
  MAX_LAB_LENGTH,
  MAX_LOCATION_DETAIL_LENGTH,
  MAX_RESOLUTION_NOTE_LENGTH,
  MAX_TITLE_LENGTH,
  sanitizeFeedbackImages,
  type FeedbackEmailSettings,
  type FeedbackInput,
  type FeedbackRecord,
  type FeedbackSeverity,
  type FeedbackStatus,
} from './feedbackLogic';
import {
  MAX_PROPOSAL_AREA_TEXT_LENGTH,
  MAX_PROPOSAL_BENEFIT_LENGTH,
  MAX_PROPOSAL_EMAIL_LENGTH,
  MAX_PROPOSAL_REVIEW_NOTE_LENGTH,
  MAX_PROPOSAL_TEXT_LENGTH,
  MAX_PROPOSAL_TITLE_LENGTH,
  isValidProposalCategory,
  isValidProposalPriority,
  isValidProposalStatus,
  type ProposalCategory,
  type ProposalInput,
  type ProposalPriority,
  type ProposalRecord,
  type ProposalStatus,
} from './proposalLogic';

function createMobileSafeFirestore(): Firestore {
  try {
    return initializeFirestore(
      app,
      { experimentalAutoDetectLongPolling: true },
      firebaseConfig.firestoreDatabaseId,
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createMobileSafeFirestore();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

function formatTimestamp(value: unknown): string | undefined {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') {
    return value;
  }
  return undefined;
}

function mapAuthorizedUser(id: string, data: DocumentData): AuthorizedUserRecord {
  const roles = normalizeRoles(data.roles, data.role);
  return {
    id,
    email: String(data.email ?? ''),
    displayName: String(data.displayName ?? ''),
    department: String(data.department ?? ''),
    role: getPrimaryRole(roles),
    roles,
    status: data.status === 'revoked' ? 'revoked' : 'active',
    note: String(data.note ?? ''),
    assignedAreaIds: sanitizeAssignedAreaIds(data.assignedAreaIds),
    grantedBy: String(data.grantedBy ?? ''),
    createdAt: formatTimestamp(data.createdAt),
    updatedAt: formatTimestamp(data.updatedAt),
  };
}

function mapAccessRequest(id: string, data: DocumentData): AccessRequestRecord {
  return {
    id,
    uid: String(data.uid ?? id),
    email: String(data.email ?? ''),
    displayName: String(data.displayName ?? ''),
    department: String(data.department ?? ''),
    reason: String(data.reason ?? ''),
    status:
      data.status === 'approved' || data.status === 'rejected'
        ? data.status
        : 'pending',
    createdAt: formatTimestamp(data.createdAt),
    updatedAt: formatTimestamp(data.updatedAt),
  };
}

export async function ensureBootstrappedAdminRecord(uid: string, displayName?: string | null): Promise<void> {
  const emailKey = emailToDocId(BOOTSTRAPPED_ADMIN_EMAIL);
  const path = `authorizedUsers/${emailKey}`;
  const ref = doc(db, 'authorizedUsers', emailKey);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        email: BOOTSTRAPPED_ADMIN_EMAIL,
        displayName: (displayName?.trim() || 'Quản trị viên hệ thống').slice(0, 100),
        department: 'Ban Quản lý 5S',
        role: 'admin',
        roles: ['admin'],
        status: 'active',
        note: 'Tài khoản quản trị viên gốc',
        assignedAreaIds: [],
        grantedBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeOwnAuthorization(
  email: string,
  onData: (record: AuthorizedUserRecord | null) => void,
  onError: (err: Error) => void,
): () => void {
  const emailKey = emailToDocId(email);
  const path = `authorizedUsers/${emailKey}`;
  const ref = doc(db, 'authorizedUsers', emailKey);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
      } else {
        onData(mapAuthorizedUser(snap.id, snap.data()));
      }
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function fetchOwnAuthorizationOnce(email: string): Promise<AuthorizedUserRecord | null> {
  const emailKey = emailToDocId(email);
  const path = `authorizedUsers/${emailKey}`;
  try {
    const snap = await getDocFromServer(doc(db, 'authorizedUsers', emailKey));
    if (!snap.exists()) return null;
    return mapAuthorizedUser(snap.id, snap.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeAuthorizedUsers(
  onData: (records: AuthorizedUserRecord[]) => void,
  onError: (err: Error) => void,
): () => void {
  const path = 'authorizedUsers';
  const q = query(collection(db, 'authorizedUsers'), orderBy('updatedAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((item) => mapAuthorizedUser(item.id, item.data()));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function createOrUpdateAuthorizedUser(
  input: AuthorizedUserInput,
  adminUid: string,
): Promise<void> {
  const normalizedEmail = normalizeEmail(input.email);
  const emailKey = emailToDocId(normalizedEmail);
  const path = `authorizedUsers/${emailKey}`;
  const ref = doc(db, 'authorizedUsers', emailKey);
  const roles = normalizeRoles(input.roles, input.role);
  const primaryRole = getPrimaryRole(roles);
  const safeAreas = roles.includes('auditor') ? sanitizeAssignedAreaIds(input.assignedAreaIds) : [];
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        displayName: input.displayName,
        department: input.department,
        role: primaryRole,
        roles,
        status: input.status,
        note: input.note,
        assignedAreaIds: safeAreas,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        email: normalizedEmail,
        displayName: input.displayName,
        department: input.department,
        role: primaryRole,
        roles,
        status: input.status,
        note: input.note,
        assignedAreaIds: safeAreas,
        grantedBy: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateAuthorizedUserFields(
  email: string,
  updates: Pick<
    AuthorizedUserInput,
    'displayName' | 'department' | 'role' | 'roles' | 'status' | 'note' | 'assignedAreaIds'
  >,
): Promise<void> {
  const emailKey = emailToDocId(email);
  const path = `authorizedUsers/${emailKey}`;
  const roles = normalizeRoles(updates.roles, updates.role);
  const primaryRole = getPrimaryRole(roles);
  const safeAreas = roles.includes('auditor') ? sanitizeAssignedAreaIds(updates.assignedAreaIds) : [];
  try {
    await updateDoc(doc(db, 'authorizedUsers', emailKey), {
      displayName: updates.displayName,
      department: updates.department,
      role: primaryRole,
      roles,
      status: updates.status,
      note: updates.note,
      assignedAreaIds: safeAreas,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAuthorizedUserRecord(email: string): Promise<void> {
  const emailKey = emailToDocId(email);
  const path = `authorizedUsers/${emailKey}`;
  try {
    await deleteDoc(doc(db, 'authorizedUsers', emailKey));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeOwnAccessRequest(
  uid: string,
  onData: (record: AccessRequestRecord | null) => void,
  onError: (err: Error) => void,
): () => void {
  const path = `accessRequests/${uid}`;
  const ref = doc(db, 'accessRequests', uid);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
      } else {
        onData(mapAccessRequest(snap.id, snap.data()));
      }
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export function subscribeAccessRequests(
  onData: (records: AccessRequestRecord[]) => void,
  onError: (err: Error) => void,
): () => void {
  const path = 'accessRequests';
  const q = query(collection(db, 'accessRequests'), orderBy('updatedAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((item) => mapAccessRequest(item.id, item.data()));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function submitOwnAccessRequest(
  uid: string,
  email: string,
  input: AccessRequestInput,
): Promise<void> {
  const path = `accessRequests/${uid}`;
  const ref = doc(db, 'accessRequests', uid);
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        displayName: input.displayName,
        department: input.department,
        reason: input.reason,
        status: 'pending',
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid,
        email: normalizeEmail(email),
        displayName: input.displayName,
        department: input.department,
        reason: input.reason,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function reviewAccessRequest(
  request: AccessRequestRecord,
  decision: Exclude<RequestStatus, 'pending'>,
  assignedRoles: UserRole | UserRole[],
  adminUid: string,
  assignedAreaIds: string[] = [],
): Promise<void> {
  const reqRef = doc(db, 'accessRequests', request.id);
  const path = `accessRequests/${request.id}`;
  const roles = normalizeRoles(
    Array.isArray(assignedRoles) ? assignedRoles : [assignedRoles],
    Array.isArray(assignedRoles) ? assignedRoles[0] : assignedRoles,
  );
  const primaryRole = getPrimaryRole(roles);
  const safeAreas = roles.includes('auditor') ? sanitizeAssignedAreaIds(assignedAreaIds) : [];
  try {
    if (decision === 'rejected') {
      await updateDoc(reqRef, {
        status: 'rejected',
        updatedAt: serverTimestamp(),
      });
      return;
    }

    const emailKey = emailToDocId(request.email);
    const userRef = doc(db, 'authorizedUsers', emailKey);
    const existingUser = await getDoc(userRef);

    const batch = writeBatch(db);
    batch.update(reqRef, {
      status: 'approved',
      updatedAt: serverTimestamp(),
    });

    if (existingUser.exists()) {
      batch.update(userRef, {
        displayName: request.displayName,
        department: request.department,
        role: primaryRole,
        roles,
        status: 'active',
        note: request.reason || 'Phê duyệt từ yêu cầu đăng nhập',
        assignedAreaIds: safeAreas,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(userRef, {
        email: normalizeEmail(request.email),
        displayName: request.displayName,
        department: request.department,
        role: primaryRole,
        roles,
        status: 'active',
        note: request.reason || 'Phê duyệt từ yêu cầu đăng nhập',
        assignedAreaIds: safeAreas,
        grantedBy: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteAccessRequestRecord(requestId: string): Promise<void> {
  const path = `accessRequests/${requestId}`;
  try {
    await deleteDoc(doc(db, 'accessRequests', requestId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// 5S Shared Workspace Cloud Sync & Immutable Backup Snapshots
// ---------------------------------------------------------------------------

async function commitBatchedOps(
  ops: Array<(batch: ReturnType<typeof writeBatch>) => void>,
): Promise<void> {
  const CHUNK_SIZE = 400;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    const slice = ops.slice(i, i + CHUNK_SIZE);
    for (const op of slice) {
      op(batch);
    }
    await batch.commit();
  }
}

export async function fetchFiveSWorkspaceOnce(): Promise<CloudWorkspaceDocuments> {
  try {
    const [areasSnap, itemsSnap, recordsSnap] = await Promise.all([
      getDocs(query(collection(db, 'fiveSAreas'), limit(200))),
      getDocs(query(collection(db, 'fiveSItems'), limit(1000))),
      getDocs(query(collection(db, 'fiveSMonthlyRecords'), limit(300))),
    ]);

    const areas: Record<string, CloudAreaPayload> = {};
    for (const d of areasSnap.docs) {
      const data = d.data();
      areas[d.id] = {
        code: String(data.code ?? ''),
        name: String(data.name ?? ''),
        department: String(data.department ?? ''),
        supervisor: String(data.supervisor ?? ''),
      };
    }

    const items: Record<string, CloudItemPayload> = {};
    for (const d of itemsSnap.docs) {
      const data = d.data();
      items[d.id] = {
        areaId: String(data.areaId ?? ''),
        frequency:
          data.frequency === 'weekly' || data.frequency === 'monthly'
            ? data.frequency
            : 'daily',
        equipment: String(data.equipment ?? ''),
        assignee: String(data.assignee ?? ''),
      };
    }

    const records: Record<string, CloudMonthlyRecordPayload & { updatedAtIso: string }> = {};
    for (const d of recordsSnap.docs) {
      const data = d.data();
      records[d.id] = {
        monthKey: String(data.monthKey ?? ''),
        areaId: String(data.areaId ?? ''),
        checks: sanitizeChecksMap(data.checks),
        personnel: sanitizePersonnelPayload(data.personnel),
        evidenceMeta: sanitizeEvidenceMetaPayload(data.evidenceMeta),
        updatedAtIso: formatTimestamp(data.updatedAt) ?? '',
      };
    }

    return { areas, items, records };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'fiveSAreas');
  }
}

export async function pushFullWorkspaceToCloud(state: FiveSState, uid: string): Promise<void> {
  const path = 'fiveSAreas';
  try {
    const cloudDocs = stateToCloudDocuments(state);

    // 1. Upsert all areas first so fiveSItems existsAfter(fiveSAreas/areaId) always succeeds
    const areaOps: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
    for (const [areaId, payload] of Object.entries(cloudDocs.areas)) {
      const ref = doc(db, 'fiveSAreas', areaId);
      areaOps.push((batch) => {
        batch.set(ref, {
          ...payload,
          updatedBy: uid,
          updatedAt: serverTimestamp(),
        });
      });
    }
    await commitBatchedOps(areaOps);

    // 2. Upsert items & monthly records
    const detailOps: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
    for (const [itemId, payload] of Object.entries(cloudDocs.items)) {
      const ref = doc(db, 'fiveSItems', itemId);
      detailOps.push((batch) => {
        batch.set(ref, {
          ...payload,
          updatedBy: uid,
          updatedAt: serverTimestamp(),
        });
      });
    }
    for (const [recordId, payload] of Object.entries(cloudDocs.records)) {
      const ref = doc(db, 'fiveSMonthlyRecords', recordId);
      detailOps.push((batch) => {
        batch.set(ref, {
          monthKey: payload.monthKey,
          areaId: payload.areaId,
          checks: payload.checks,
          personnel: payload.personnel,
          evidenceMeta: payload.evidenceMeta,
          updatedBy: uid,
          updatedAt: serverTimestamp(),
        });
      });
    }
    const reviewPayloads = extractEvidenceReviewPayloads(state);
    for (const [reviewId, review] of Object.entries(reviewPayloads)) {
      const ref = doc(db, 'fiveSEvidenceReviews', reviewId);
      detailOps.push((batch) => {
        batch.set(ref, {
          monthKey: review.monthKey,
          areaId: review.areaId,
          confirmer: review.confirmer,
          notes: review.notes,
          updatedBy: uid,
          updatedAt: serverTimestamp(),
        });
      });
    }
    const photoPayloads = extractEvidencePhotoPayloads(state);
    for (const [photoDocId, photo] of Object.entries(photoPayloads)) {
      const ref = doc(db, 'fiveSEvidencePhotos', photoDocId);
      detailOps.push((batch) => {
        batch.set(ref, {
          monthKey: photo.monthKey,
          areaId: photo.areaId,
          categoryId: photo.categoryId,
          beforeImage: photo.beforeImage,
          afterImage: photo.afterImage,
          updatedBy: uid,
          updatedAt: serverTimestamp(),
        });
      });
    }
    await commitBatchedOps(detailOps);

    // 3. Prune deleted items & areas that are no longer in current state
    const [existingAreasSnap, existingItemsSnap] = await Promise.all([
      getDocs(query(collection(db, 'fiveSAreas'), limit(200))),
      getDocs(query(collection(db, 'fiveSItems'), limit(1000))),
    ]);

    const deleteOps: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
    for (const d of existingItemsSnap.docs) {
      if (!(d.id in cloudDocs.items)) {
        deleteOps.push((batch) => batch.delete(doc(db, 'fiveSItems', d.id)));
      }
    }
    for (const d of existingAreasSnap.docs) {
      if (!(d.id in cloudDocs.areas)) {
        deleteOps.push((batch) => batch.delete(doc(db, 'fiveSAreas', d.id)));
      }
    }
    if (deleteOps.length > 0) {
      await commitBatchedOps(deleteOps);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function upsertCloudArea(area: Area, uid: string): Promise<void> {
  const safeId = sanitizeDocId(area.id, 'area');
  const path = `fiveSAreas/${safeId}`;
  try {
    await setDoc(doc(db, 'fiveSAreas', safeId), {
      ...sanitizeAreaPayload(area),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudAreaAndItems(areaId: string, itemIds: string[]): Promise<void> {
  const safeAreaId = sanitizeDocId(areaId, 'area');
  const path = `fiveSAreas/${safeAreaId}`;
  try {
    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
    for (const itemId of itemIds) {
      const safeItemId = sanitizeDocId(itemId, 'item');
      ops.push((batch) => batch.delete(doc(db, 'fiveSItems', safeItemId)));
    }
    ops.push((batch) => batch.delete(doc(db, 'fiveSAreas', safeAreaId)));
    await commitBatchedOps(ops);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertCloudItem(item: ChecklistItem, uid: string): Promise<void> {
  const safeId = sanitizeDocId(item.id, 'item');
  const path = `fiveSItems/${safeId}`;
  try {
    await setDoc(doc(db, 'fiveSItems', safeId), {
      ...sanitizeItemPayload(item),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudItem(itemId: string): Promise<void> {
  const safeId = sanitizeDocId(itemId, 'item');
  const path = `fiveSItems/${safeId}`;
  try {
    await deleteDoc(doc(db, 'fiveSItems', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertCloudMonthlyRecord(
  state: FiveSState,
  monthKey: string,
  areaId: string,
  uid: string,
  canEditPersonnel = true,
): Promise<void> {
  const safeAreaId = sanitizeDocId(areaId, 'area');
  const recordId = toFirestoreRecordId(monthKey, safeAreaId);
  if (!recordId) return;
  const storageKey = createStorageKey(monthKey, areaId);
  const path = `fiveSMonthlyRecords/${recordId}`;
  const ref = doc(db, 'fiveSMonthlyRecords', recordId);
  const checks = sanitizeChecksMap(state.checks[storageKey]);
  const evidenceMeta = sanitizeEvidenceMetaPayload(state.evidence[storageKey]);
  try {
    if (canEditPersonnel) {
      await setDoc(ref, {
        monthKey,
        areaId: safeAreaId,
        checks,
        personnel: sanitizePersonnelPayload(state.personnel[storageKey]),
        evidenceMeta,
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
      return;
    }

    // Scoped auditor path: update checks + evidenceMeta only (never mutate personnel)
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        checks,
        evidenceMeta,
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        monthKey,
        areaId: safeAreaId,
        checks,
        personnel: { teamLeader: '', inspector: '', approver: '' },
        evidenceMeta,
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchEvidenceReviewsOnce(): Promise<Record<string, EvidenceReviewEntry>> {
  const path = 'fiveSEvidenceReviews';
  try {
    const snap = await getDocs(query(collection(db, 'fiveSEvidenceReviews'), limit(300)));
    const result: Record<string, EvidenceReviewEntry> = {};
    for (const d of snap.docs) {
      const data = d.data();
      const monthKey = String(data.monthKey ?? '');
      const areaId = String(data.areaId ?? '');
      if (!monthKey || !areaId) continue;
      result[d.id] = {
        id: d.id,
        monthKey,
        areaId,
        confirmer: String(data.confirmer ?? ''),
        notes: String(data.notes ?? ''),
        updatedBy: String(data.updatedBy ?? ''),
        updatedAt: formatTimestamp(data.updatedAt),
      };
    }
    return result;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertCloudEvidenceReview(params: {
  monthKey: string;
  areaId: string;
  confirmer: string;
  notes: string;
  uid: string;
}): Promise<void> {
  const safeAreaId = sanitizeDocId(params.areaId, 'area');
  const reviewId = toFirestoreRecordId(params.monthKey, safeAreaId);
  if (!reviewId) return;
  const path = `fiveSEvidenceReviews/${reviewId}`;
  const clean = sanitizeEvidenceReviewPayload(
    params.monthKey,
    safeAreaId,
    params.confirmer,
    params.notes,
  );
  try {
    await setDoc(doc(db, 'fiveSEvidenceReviews', reviewId), {
      monthKey: clean.monthKey,
      areaId: clean.areaId,
      confirmer: clean.confirmer,
      notes: clean.notes,
      updatedBy: params.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function mapEvidencePhotoDoc(id: string, data: DocumentData): EvidenceCategoryPhotoDoc | null {
  const monthKey = String(data.monthKey ?? '');
  const areaId = String(data.areaId ?? '');
  const rawCat = String(data.categoryId ?? '') as EvidenceCategoryId;
  if (!monthKey || !areaId || !EVIDENCE_CATEGORY_IDS.includes(rawCat)) return null;
  return {
    id,
    monthKey,
    areaId,
    categoryId: rawCat,
    beforeImage: sanitizeEvidenceImageValue(data.beforeImage),
    afterImage: sanitizeEvidenceImageValue(data.afterImage),
    updatedBy: String(data.updatedBy ?? ''),
    updatedAt: formatTimestamp(data.updatedAt),
  };
}

export async function fetchEvidencePhotosOnce(): Promise<
  Record<string, EvidenceCategoryPhotoDoc>
> {
  const path = 'fiveSEvidencePhotos';
  try {
    const snap = await getDocs(query(collection(db, 'fiveSEvidencePhotos'), limit(500)));
    const result: Record<string, EvidenceCategoryPhotoDoc> = {};
    for (const d of snap.docs) {
      const mapped = mapEvidencePhotoDoc(d.id, d.data());
      if (mapped) {
        result[d.id] = mapped;
      }
    }
    return result;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeEvidencePhotos(
  onData: (photos: Record<string, EvidenceCategoryPhotoDoc>) => void,
  onError: (err: Error) => void,
): () => void {
  const path = 'fiveSEvidencePhotos';
  const q = query(collection(db, 'fiveSEvidencePhotos'), limit(500));
  return onSnapshot(
    q,
    (snapshot) => {
      const result: Record<string, EvidenceCategoryPhotoDoc> = {};
      for (const d of snapshot.docs) {
        const mapped = mapEvidencePhotoDoc(d.id, d.data());
        if (mapped) {
          result[d.id] = mapped;
        }
      }
      onData(result);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function upsertCloudEvidencePhotos(
  entry: EvidenceEntry,
  prevEntry: EvidenceEntry | undefined,
  uid: string,
): Promise<void> {
  const safeAreaId = sanitizeDocId(entry.areaId, 'area');
  const nextCats = normalizeEvidenceCategories(entry);
  const prevCats = normalizeEvidenceCategories(prevEntry);
  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

  for (const catId of EVIDENCE_CATEGORY_IDS) {
    const docId = toFirestoreEvidencePhotoId(entry.monthKey, safeAreaId, catId);
    if (!docId) continue;
    const clean = sanitizeEvidencePhotoPayload(
      entry.monthKey,
      safeAreaId,
      catId,
      nextCats[catId].beforeImage,
      nextCats[catId].afterImage,
    );
    const prevClean = sanitizeEvidencePhotoPayload(
      entry.monthKey,
      safeAreaId,
      catId,
      prevCats[catId].beforeImage,
      prevCats[catId].afterImage,
    );
    const hasCurrentImages = Boolean(clean.beforeImage || clean.afterImage);
    const changedSincePrev =
      clean.beforeImage !== prevClean.beforeImage || clean.afterImage !== prevClean.afterImage;

    // Only write categories that contain photos or were cleared compared to previous state
    if (!hasCurrentImages && !changedSincePrev) continue;

    const ref = doc(db, 'fiveSEvidencePhotos', docId);
    ops.push((batch) => {
      batch.set(ref, {
        monthKey: clean.monthKey,
        areaId: clean.areaId,
        categoryId: clean.categoryId,
        beforeImage: clean.beforeImage,
        afterImage: clean.afterImage,
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    });
  }

  if (ops.length === 0) return;
  const path = `fiveSEvidencePhotos/${entry.monthKey}__${safeAreaId}`;
  try {
    await commitBatchedOps(ops);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function mapCloudBackup(id: string, data: DocumentData): CloudBackupSnapshot {
  return {
    id,
    label: String(data.label ?? 'Bản sao lưu 5S'),
    monthKey: String(data.monthKey ?? '2026-12'),
    areaCount: Number(data.areaCount ?? 0),
    itemCount: Number(data.itemCount ?? 0),
    recordCount: Number(data.recordCount ?? 0),
    areas: (data.areas as Record<string, CloudAreaPayload>) ?? {},
    items: (data.items as Record<string, CloudItemPayload>) ?? {},
    records:
      (data.records as Record<string, CloudMonthlyRecordPayload & { updatedAtIso: string }>) ?? {},
    createdBy: String(data.createdBy ?? ''),
    createdByName: String(data.createdByName ?? 'Quản trị viên'),
    createdAt: formatTimestamp(data.createdAt),
  };
}

export async function fetchCloudBackups(maxCount = 20): Promise<CloudBackupSnapshot[]> {
  const path = 'fiveSBackups';
  try {
    const q = query(
      collection(db, 'fiveSBackups'),
      orderBy('createdAt', 'desc'),
      limit(maxCount),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapCloudBackup(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCloudBackupSnapshot(
  state: FiveSState,
  monthKey: string,
  label: string,
  uid: string,
  createdByName: string,
): Promise<CloudBackupSnapshot> {
  const backupId = `backup_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `fiveSBackups/${backupId}`;
  const payload = buildCloudBackupPayload(state, monthKey, label, uid, createdByName);
  try {
    await setDoc(doc(db, 'fiveSBackups', backupId), {
      ...payload,
      createdAt: serverTimestamp(),
    });
    return {
      id: backupId,
      ...payload,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCloudBackupSnapshot(backupId: string): Promise<void> {
  const safeId = sanitizeDocId(backupId, 'backup');
  const path = `fiveSBackups/${safeId}`;
  try {
    await deleteDoc(doc(db, 'fiveSBackups', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// 5S Feedback / Incident Reports (Phản ánh) — Admin & Supervisor only
// ---------------------------------------------------------------------------

function sanitizeFeedbackSeverity(val: unknown): FeedbackSeverity {
  if (val === 'high' || val === 'medium' || val === 'low') return val;
  return 'medium';
}

function sanitizeFeedbackStatus(val: unknown): FeedbackStatus {
  if (val === 'resolved' || val === 'in_progress' || val === 'open') return val;
  return 'open';
}

function mapFeedbackRecord(id: string, data: DocumentData): FeedbackRecord {
  return {
    id,
    title: String(data.title ?? ''),
    lab: String(data.lab ?? ''),
    areaId: String(data.areaId ?? ''),
    areaCode: String(data.areaCode ?? ''),
    areaName: String(data.areaName ?? ''),
    floor: String(data.floor ?? ''),
    locationDetail: String(data.locationDetail ?? ''),
    reportedAt: String(data.reportedAt ?? ''),
    description: String(data.description ?? ''),
    severity: sanitizeFeedbackSeverity(data.severity),
    status: sanitizeFeedbackStatus(data.status),
    resolutionNote: String(data.resolutionNote ?? ''),
    images: sanitizeFeedbackImages(data.images),
    notifyEmail: String(data.notifyEmail ?? ''),
    reporterId: String(data.reporterId ?? ''),
    reporterName: String(data.reporterName ?? 'Quản lý 5S'),
    updatedBy: String(data.updatedBy ?? ''),
    createdAt: formatTimestamp(data.createdAt),
    updatedAt: formatTimestamp(data.updatedAt),
  };
}

function buildSanitizedFeedbackMutableFields(input: FeedbackInput, uid: string) {
  return {
    title: input.title.trim().slice(0, MAX_TITLE_LENGTH),
    lab: input.lab.trim().slice(0, MAX_LAB_LENGTH),
    areaId: sanitizeDocId(input.areaId, 'area'),
    areaCode: input.areaCode.trim().slice(0, MAX_AREA_CODE_LENGTH),
    areaName: input.areaName.trim().slice(0, MAX_AREA_NAME_LENGTH),
    floor: input.floor.trim().slice(0, MAX_FLOOR_LENGTH),
    locationDetail: input.locationDetail.trim().slice(0, MAX_LOCATION_DETAIL_LENGTH),
    reportedAt: input.reportedAt.trim().slice(0, 32),
    description: input.description.trim().slice(0, MAX_DESCRIPTION_LENGTH),
    severity: sanitizeFeedbackSeverity(input.severity),
    status: sanitizeFeedbackStatus(input.status),
    resolutionNote: input.resolutionNote.trim().slice(0, MAX_RESOLUTION_NOTE_LENGTH),
    images: sanitizeFeedbackImages(input.images),
    notifyEmail: (input.notifyEmail ?? '').trim().toLowerCase().slice(0, MAX_EMAIL_LENGTH),
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  };
}

export function subscribeFeedbackRecords(
  onData: (records: FeedbackRecord[]) => void,
  onError: (err: Error) => void,
  maxCount = 100,
): () => void {
  const path = 'fiveSFeedback';
  const q = query(
    collection(db, 'fiveSFeedback'),
    orderBy('updatedAt', 'desc'),
    limit(maxCount),
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((item) => mapFeedbackRecord(item.id, item.data()));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function createFeedbackRecord(
  input: FeedbackInput,
  uid: string,
  reporterName: string,
): Promise<string> {
  const feedbackId = `fb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `fiveSFeedback/${feedbackId}`;
  const mutable = buildSanitizedFeedbackMutableFields(input, uid);
  const safeReporterName = (reporterName.trim() || 'Quản lý 5S').slice(0, 100);
  try {
    await setDoc(doc(db, 'fiveSFeedback', feedbackId), {
      ...mutable,
      reporterId: uid,
      reporterName: safeReporterName,
      createdAt: serverTimestamp(),
    });
    return feedbackId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateFeedbackRecord(
  feedbackId: string,
  input: FeedbackInput,
  uid: string,
): Promise<void> {
  const safeId = sanitizeDocId(feedbackId, 'fb');
  const path = `fiveSFeedback/${safeId}`;
  const mutable = buildSanitizedFeedbackMutableFields(input, uid);
  try {
    await updateDoc(doc(db, 'fiveSFeedback', safeId), mutable);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteFeedbackRecord(feedbackId: string): Promise<void> {
  const safeId = sanitizeDocId(feedbackId, 'fb');
  const path = `fiveSFeedback/${safeId}`;
  try {
    await deleteDoc(doc(db, 'fiveSFeedback', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchFeedbackEmailSettingsOnce(): Promise<FeedbackEmailSettings> {
  const path = 'fiveSSettings/feedbackEmail';
  try {
    const snap = await getDoc(doc(db, 'fiveSSettings', 'feedbackEmail'));
    if (!snap.exists()) {
      return DEFAULT_FEEDBACK_EMAIL_SETTINGS;
    }
    const data = snap.data();
    return {
      departmentHeadName:
        String(data.departmentHeadName ?? '').trim() ||
        DEFAULT_FEEDBACK_EMAIL_SETTINGS.departmentHeadName,
      departmentHeadEmail:
        String(data.departmentHeadEmail ?? '').trim().toLowerCase() ||
        DEFAULT_FEEDBACK_EMAIL_SETTINGS.departmentHeadEmail,
      ccEmails: String(data.ccEmails ?? '').trim(),
      updatedBy: String(data.updatedBy ?? ''),
      updatedAt: formatTimestamp(data.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveFeedbackEmailSettings(
  input: Pick<FeedbackEmailSettings, 'departmentHeadName' | 'departmentHeadEmail' | 'ccEmails'>,
  uid: string,
): Promise<void> {
  const path = 'fiveSSettings/feedbackEmail';
  try {
    await setDoc(doc(db, 'fiveSSettings', 'feedbackEmail'), {
      departmentHeadName: input.departmentHeadName.trim().slice(0, MAX_DEPT_HEAD_NAME_LENGTH),
      departmentHeadEmail: input.departmentHeadEmail.trim().toLowerCase().slice(0, MAX_EMAIL_LENGTH),
      ccEmails: input.ccEmails.trim().slice(0, MAX_CC_EMAILS_LENGTH),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------------------------------------------------------------------------
// 5S Improvement Proposals (Kiến nghị) — All active users create & read own;
// Admin & Supervisor read and review all proposals
// ---------------------------------------------------------------------------

function sanitizeProposalCategory(val: unknown): ProposalCategory {
  return isValidProposalCategory(val) ? val : 'process_improvement';
}

function sanitizeProposalPriority(val: unknown): ProposalPriority {
  return isValidProposalPriority(val) ? val : 'normal';
}

function sanitizeProposalStatus(val: unknown): ProposalStatus {
  return isValidProposalStatus(val) ? val : 'submitted';
}

function mapProposalRecord(id: string, data: DocumentData): ProposalRecord {
  return {
    id,
    title: String(data.title ?? ''),
    category: sanitizeProposalCategory(data.category),
    priority: sanitizeProposalPriority(data.priority),
    status: sanitizeProposalStatus(data.status),
    areaId: String(data.areaId ?? ''),
    areaCode: String(data.areaCode ?? ''),
    areaName: String(data.areaName ?? ''),
    proposedAreaChange: String(data.proposedAreaChange ?? ''),
    processImprovement: String(data.processImprovement ?? ''),
    proposedSolution: String(data.proposedSolution ?? ''),
    expectedBenefit: String(data.expectedBenefit ?? ''),
    reviewNote: String(data.reviewNote ?? ''),
    recipientEmail: String(data.recipientEmail ?? ''),
    images: sanitizeFeedbackImages(data.images),
    submittedAt: String(data.submittedAt ?? ''),
    proposerId: String(data.proposerId ?? ''),
    proposerName: String(data.proposerName ?? 'Nhân sự 5S'),
    updatedBy: String(data.updatedBy ?? ''),
    createdAt: formatTimestamp(data.createdAt),
    updatedAt: formatTimestamp(data.updatedAt),
  };
}

function buildSanitizedProposalMutableFields(input: ProposalInput, uid: string) {
  return {
    title: input.title.trim().slice(0, MAX_PROPOSAL_TITLE_LENGTH),
    category: sanitizeProposalCategory(input.category),
    priority: sanitizeProposalPriority(input.priority),
    status: sanitizeProposalStatus(input.status),
    areaId: sanitizeDocId(input.areaId, 'area'),
    areaCode: input.areaCode.trim().slice(0, MAX_AREA_CODE_LENGTH),
    areaName: input.areaName.trim().slice(0, MAX_AREA_NAME_LENGTH),
    proposedAreaChange: input.proposedAreaChange.trim().slice(0, MAX_PROPOSAL_AREA_TEXT_LENGTH),
    processImprovement: input.processImprovement.trim().slice(0, MAX_PROPOSAL_TEXT_LENGTH),
    proposedSolution: input.proposedSolution.trim().slice(0, MAX_PROPOSAL_TEXT_LENGTH),
    expectedBenefit: input.expectedBenefit.trim().slice(0, MAX_PROPOSAL_BENEFIT_LENGTH),
    reviewNote: input.reviewNote.trim().slice(0, MAX_PROPOSAL_REVIEW_NOTE_LENGTH),
    recipientEmail: input.recipientEmail.trim().toLowerCase().slice(0, MAX_PROPOSAL_EMAIL_LENGTH),
    images: sanitizeFeedbackImages(input.images),
    submittedAt: input.submittedAt.trim().slice(0, 32),
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  };
}

export function subscribeProposalRecords(
  onData: (records: ProposalRecord[]) => void,
  onError: (err: Error) => void,
  includeAll: boolean,
  uid: string,
  maxCount = 100,
): () => void {
  const path = 'fiveSProposals';
  const q = includeAll
    ? query(collection(db, 'fiveSProposals'), orderBy('updatedAt', 'desc'), limit(maxCount))
    : query(collection(db, 'fiveSProposals'), where('proposerId', '==', uid), limit(maxCount));

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((item) => mapProposalRecord(item.id, item.data()));
      if (!includeAll) {
        list.sort((a, b) => (b.updatedAt ?? b.submittedAt).localeCompare(a.updatedAt ?? a.submittedAt));
      }
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function createProposalRecord(
  input: ProposalInput,
  uid: string,
  proposerName: string,
): Promise<string> {
  const proposalId = `prop_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `fiveSProposals/${proposalId}`;
  const mutable = buildSanitizedProposalMutableFields(input, uid);
  const safeProposerName = (proposerName.trim() || 'Nhân sự 5S').slice(0, 100);
  try {
    await setDoc(doc(db, 'fiveSProposals', proposalId), {
      ...mutable,
      proposerId: uid,
      proposerName: safeProposerName,
      createdAt: serverTimestamp(),
    });
    return proposalId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateProposalRecord(
  proposalId: string,
  input: ProposalInput,
  uid: string,
): Promise<void> {
  const safeId = sanitizeDocId(proposalId, 'prop');
  const path = `fiveSProposals/${safeId}`;
  const mutable = buildSanitizedProposalMutableFields(input, uid);
  try {
    await updateDoc(doc(db, 'fiveSProposals', safeId), mutable);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProposalRecord(proposalId: string): Promise<void> {
  const safeId = sanitizeDocId(proposalId, 'prop');
  const path = `fiveSProposals/${safeId}`;
  try {
    await deleteDoc(doc(db, 'fiveSProposals', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}



