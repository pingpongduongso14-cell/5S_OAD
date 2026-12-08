import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APP_PACKAGE_NAME,
  MAX_CLOUD_EVIDENCE_IMAGE_LENGTH,
  PUBLISHED_APP_URL,
  buildCloudBackupPayload,
  buildShortcutHtmlContent,
  cloudDocumentsToState,
  extractEvidencePhotoPayloads,
  extractEvidenceReviewPayloads,
  fromFirestoreEvidencePhotoId,
  fromFirestoreRecordId,
  mergeEvidencePhotosIntoState,
  resolvePackagedShareUrl,
  resolveShareableAppUrl,
  restoreStateFromBackup,
  sanitizeDocId,
  sanitizeEvidenceImageValue,
  sanitizeEvidencePhotoPayload,
  stateToCloudDocuments,
  toFirestoreEvidencePhotoId,
  toFirestoreRecordId,
} from './cloudSyncLogic';
import { createSeedState } from '../data/seedData';

test('resolveShareableAppUrl and resolvePackagedShareUrl return 5S_OAD packaged links cleanly', () => {
  assert.equal(resolveShareableAppUrl('http://localhost:3000'), PUBLISHED_APP_URL);
  assert.equal(
    resolveShareableAppUrl(
      'https://ais-dev-jw7y2exyz3jxfjgqhqsiwg-825476165305.asia-northeast1.run.app',
    ),
    PUBLISHED_APP_URL,
  );
  assert.equal(
    resolveShareableAppUrl('https://custom.5s-lab.vn/'),
    'https://custom.5s-lab.vn',
  );
  assert.equal(
    resolvePackagedShareUrl('http://localhost:3000'),
    `${PUBLISHED_APP_URL}/?app=${APP_PACKAGE_NAME}`,
  );
  assert.equal(
    resolvePackagedShareUrl('https://custom.5s-lab.vn/', '5S_OAD'),
    'https://custom.5s-lab.vn/?app=5S_OAD',
  );
  assert.equal(
    resolvePackagedShareUrl('https://labteam.github.io', '5S_OAD', '/5S_OAD/'),
    'https://labteam.github.io/5S_OAD/?app=5S_OAD',
  );

  const html = buildShortcutHtmlContent(`${PUBLISHED_APP_URL}/?app=5S_OAD`, '5S_OAD');
  assert.ok(html.includes('<title>5S_OAD</title>'));
  assert.ok(html.includes(`${PUBLISHED_APP_URL}/?app=5S_OAD`));
});

test('toFirestoreRecordId and fromFirestoreRecordId roundtrip cleanly', () => {
  const id = toFirestoreRecordId('2026-12', 'area-line-a');
  assert.equal(id, '2026-12__area-line-a');
  assert.deepEqual(fromFirestoreRecordId(id!), {
    monthKey: '2026-12',
    areaId: 'area-line-a',
  });
  assert.equal(toFirestoreRecordId('bad-month', 'area-1'), null);
  assert.equal(fromFirestoreRecordId('invalid_key'), null);
});

test('sanitizeDocId strips disallowed Firestore ID characters', () => {
  assert.equal(sanitizeDocId('area/01::test!'), 'area_01__test_');
  assert.equal(sanitizeDocId('   ', 'kv'), 'kv_1');
});

test('stateToCloudDocuments strips raw base64 images and preserves metadata + sorted areas on restore', () => {
  const seed = createSeedState();
  // Add an out-of-order KV-10 and KV-02 style check
  seed.areas.push({
    id: 'area-kv-10',
    code: 'KV-10',
    name: 'Phòng Lab Hóa 10',
    department: 'Phòng Hóa',
    supervisor: 'THAVŨ',
  });

  const docs = stateToCloudDocuments(seed);
  assert.equal(Object.keys(docs.areas).length, seed.areas.length);
  assert.equal(Object.keys(docs.items).length, seed.items.length);

  // Verify no raw image fields or restricted Trưởng Labo fields exist in shared cloud records
  const firstRec = Object.values(docs.records)[0];
  assert.ok(firstRec);
  assert.equal('beforeImage' in firstRec.evidenceMeta, false);
  assert.equal('afterImage' in firstRec.evidenceMeta, false);
  assert.equal(firstRec.evidenceMeta.confirmer, '');
  assert.equal(firstRec.evidenceMeta.notes, '');
  assert.ok(firstRec.evidenceMeta.equipmentBeforeCaption);
  assert.ok(firstRec.evidenceMeta.infraBeforeCaption);

  // Extract isolated review payloads for Admin/Supervisor collection
  const reviewPayloads = extractEvidenceReviewPayloads(seed);
  const reviewKeyA = '2026-12__area-line-a';
  assert.equal(reviewPayloads[reviewKeyA].confirmer, seed.evidence['2026-12::area-line-a'].confirmer);
  assert.equal(reviewPayloads[reviewKeyA].notes, seed.evidence['2026-12::area-line-a'].notes);

  // Hydrate back while preserving local images across all 3 categories
  const hydrated = cloudDocumentsToState(docs, seed, {
    [reviewKeyA]: {
      id: reviewKeyA,
      ...reviewPayloads[reviewKeyA],
    },
  });
  assert.equal(hydrated.areas.length, seed.areas.length);
  assert.equal(hydrated.areas[0].code, 'KV-01');
  assert.equal(hydrated.areas[hydrated.areas.length - 1].code, 'KV-10');
  const keyA = '2026-12::area-line-a';
  assert.equal(hydrated.evidence[keyA].beforeImage, seed.evidence[keyA].beforeImage);
  assert.equal(
    hydrated.evidence[keyA].categories?.equipment?.beforeImage,
    seed.evidence[keyA].categories?.equipment?.beforeImage,
  );
  assert.equal(hydrated.evidence[keyA].confirmer, seed.evidence[keyA].confirmer);

  // When non-supervisor hydrates without local seed and without reviews, confirmer/notes remain empty
  const nonSupervisorHydrated = cloudDocumentsToState(docs);
  assert.equal(nonSupervisorHydrated.evidence[keyA].confirmer, '');
  assert.equal(nonSupervisorHydrated.evidence[keyA].notes, '');
});

test('buildCloudBackupPayload and restoreStateFromBackup roundtrip counts and data accurately', () => {
  const seed = createSeedState();
  const payload = buildCloudBackupPayload(
    seed,
    '2026-12',
    'Chốt sổ tháng 12',
    'uid-admin-1',
    'Quản trị Labo',
  );

  assert.equal(payload.label, 'Chốt sổ tháng 12');
  assert.equal(payload.areaCount, seed.areas.length);
  assert.equal(payload.itemCount, seed.items.length);
  assert.ok(payload.recordCount >= 4);
  assert.equal(payload.createdBy, 'uid-admin-1');
  assert.equal(payload.createdByName, 'Quản trị Labo');

  const restored = restoreStateFromBackup(payload, seed);
  assert.equal(restored.areas.length, seed.areas.length);
  assert.equal(restored.items.length, seed.items.length);
  assert.deepEqual(
    restored.checks['2026-12::area-line-a'],
    seed.checks['2026-12::area-line-a'],
  );
});

test('toFirestoreEvidencePhotoId, sanitizeEvidenceImageValue, and extractEvidencePhotoPayloads validate cleanly', () => {
  const docId = toFirestoreEvidencePhotoId('2026-12', 'area-line-a', 'equipment');
  assert.equal(docId, '2026-12__area-line-a__equipment');
  assert.deepEqual(fromFirestoreEvidencePhotoId(docId!), {
    monthKey: '2026-12',
    areaId: 'area-line-a',
    categoryId: 'equipment',
  });
  assert.equal(toFirestoreEvidencePhotoId('invalid', 'area-line-a', 'overview'), null);
  assert.equal(fromFirestoreEvidencePhotoId('2026-12__area-line-a__unknown'), null);

  // Strips raw newlines from mobile base64 strings, rejects unsafe URLs and oversized payloads
  assert.equal(
    sanitizeEvidenceImageValue('  data:image/jpeg;base64,ABC\r\nDEF  '),
    'data:image/jpeg;base64,ABCDEF',
  );
  assert.equal(sanitizeEvidenceImageValue('javascript:alert(1)'), '');
  assert.equal(sanitizeEvidenceImageValue('https://evil.example/a.png'), '');
  assert.equal(
    sanitizeEvidenceImageValue(`data:image/png;base64,${'A'.repeat(MAX_CLOUD_EVIDENCE_IMAGE_LENGTH)}`),
    '',
  );

  const sanitized = sanitizeEvidencePhotoPayload(
    '2026-12',
    'area/kv-2',
    'infrastructure',
    'data:image/jpeg;base64,BEFORE123',
    'javascript:void(0)',
  );
  assert.equal(sanitized.areaId, 'area_kv-2');
  assert.equal(sanitized.beforeImage, 'data:image/jpeg;base64,BEFORE123');
  assert.equal(sanitized.afterImage, '');

  const seed = createSeedState();
  const payloads = extractEvidencePhotoPayloads(seed);
  const eqId = toFirestoreEvidencePhotoId('2026-12', 'area-line-a', 'equipment')!;
  assert.ok(payloads[eqId]);
  assert.equal(
    payloads[eqId].beforeImage,
    seed.evidence['2026-12::area-line-a'].categories?.equipment?.beforeImage,
  );
});

test('cloudDocumentsToState and mergeEvidencePhotosIntoState restore mobile cloud photos even without a monthly record', () => {
  const seed = createSeedState();
  const docs = stateToCloudDocuments(seed);

  // Strip local state completely (simulating Desktop receiving a Mobile upload)
  const mobilePhotoId = toFirestoreEvidencePhotoId('2026-12', 'area-line-c', 'infrastructure')!;
  const mobileDocsOnly = {
    areas: docs.areas,
    items: docs.items,
    records: {},
  };

  const hydrated = cloudDocumentsToState(mobileDocsOnly, undefined, undefined, {
    [mobilePhotoId]: {
      id: mobilePhotoId,
      monthKey: '2026-12',
      areaId: 'area-line-c',
      categoryId: 'infrastructure',
      beforeImage: 'data:image/jpeg;base64,MOBILE_BEFORE',
      afterImage: 'data:image/jpeg;base64,MOBILE_AFTER',
      updatedBy: 'uid-auditor',
      updatedAt: '2026-12-08T10:00:00.000Z',
    },
  });

  const entryC = hydrated.evidence['2026-12::area-line-c'];
  assert.ok(entryC);
  assert.equal(entryC.categories?.infrastructure?.beforeImage, 'data:image/jpeg;base64,MOBILE_BEFORE');
  assert.equal(entryC.categories?.infrastructure?.afterImage, 'data:image/jpeg;base64,MOBILE_AFTER');

  // Real-time merge updates equipment photos while preserving existing captions, capturedAt, and reviews
  const existingState = {
    ...seed,
    evidence: {
      '2026-12::area-line-a': {
        ...seed.evidence['2026-12::area-line-a'],
        confirmer: 'Trưởng Labo X',
        notes: 'Ghi chú đánh giá riêng',
        capturedAt: '2026-12-08',
      },
    },
  };
  const eqDocId = toFirestoreEvidencePhotoId('2026-12', 'area-line-a', 'equipment')!;
  const merged = mergeEvidencePhotosIntoState(existingState, {
    [eqDocId]: {
      id: eqDocId,
      monthKey: '2026-12',
      areaId: 'area-line-a',
      categoryId: 'equipment',
      beforeImage: 'data:image/jpeg;base64,NEW_MOBILE_EQ',
      afterImage: '',
      updatedBy: 'uid-mobile',
      updatedAt: '2026-12-08T11:00:00.000Z',
    },
  });

  const mergedA = merged.evidence['2026-12::area-line-a'];
  assert.equal(mergedA.categories?.equipment?.beforeImage, 'data:image/jpeg;base64,NEW_MOBILE_EQ');
  assert.equal(mergedA.categories?.equipment?.afterImage, '');
  assert.equal(
    mergedA.categories?.equipment?.beforeCaption,
    seed.evidence['2026-12::area-line-a'].categories?.equipment?.beforeCaption,
  );
  assert.equal(mergedA.confirmer, 'Trưởng Labo X');
  assert.equal(mergedA.notes, 'Ghi chú đánh giá riêng');
  assert.equal(mergedA.capturedAt, '2026-12-08');
});
