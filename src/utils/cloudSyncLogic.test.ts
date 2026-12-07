import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APP_PACKAGE_NAME,
  PUBLISHED_APP_URL,
  buildCloudBackupPayload,
  buildShortcutHtmlContent,
  cloudDocumentsToState,
  fromFirestoreRecordId,
  resolvePackagedShareUrl,
  resolveShareableAppUrl,
  restoreStateFromBackup,
  sanitizeDocId,
  stateToCloudDocuments,
  toFirestoreRecordId,
} from './cloudSyncLogic';
import { createSeedState } from '../data/seedData';

test('resolveShareableAppUrl and resolvePackagedShareUrl return 5S_HCNSTP packaged links cleanly', () => {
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
    resolvePackagedShareUrl('https://custom.5s-lab.vn/', '5S_HCNSTP'),
    'https://custom.5s-lab.vn/?app=5S_HCNSTP',
  );
  assert.equal(
    resolvePackagedShareUrl('https://labteam.github.io', '5S_HCNSTP', '/5S_HCNSTP/'),
    'https://labteam.github.io/5S_HCNSTP/?app=5S_HCNSTP',
  );

  const html = buildShortcutHtmlContent(`${PUBLISHED_APP_URL}/?app=5S_HCNSTP`, '5S_HCNSTP');
  assert.ok(html.includes('<title>5S_HCNSTP'));
  assert.ok(html.includes(`${PUBLISHED_APP_URL}/?app=5S_HCNSTP`));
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

  // Verify no raw image fields exist in cloud records
  const firstRec = Object.values(docs.records)[0];
  assert.ok(firstRec);
  assert.equal('beforeImage' in firstRec.evidenceMeta, false);
  assert.equal('afterImage' in firstRec.evidenceMeta, false);

  // Hydrate back while preserving local images
  const hydrated = cloudDocumentsToState(docs, seed);
  assert.equal(hydrated.areas.length, seed.areas.length);
  assert.equal(hydrated.areas[0].code, 'KV-01');
  assert.equal(hydrated.areas[hydrated.areas.length - 1].code, 'KV-10');
  const keyA = '2026-12::area-line-a';
  assert.equal(hydrated.evidence[keyA].beforeImage, seed.evidence[keyA].beforeImage);
  assert.equal(hydrated.evidence[keyA].confirmer, seed.evidence[keyA].confirmer);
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
