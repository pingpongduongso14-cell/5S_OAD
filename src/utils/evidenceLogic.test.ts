import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EVIDENCE_CATEGORIES,
  buildEvidenceEntry,
  countEvidencePhotos,
  createEmptyCategoryPhotos,
  hasAnyEvidenceDisplayableContent,
  hasAnyEvidencePhoto,
  normalizeEvidenceCategories,
  stripEvidenceEvaluationFields,
  stripStateEvidenceEvaluation,
} from './evidenceLogic';
import { createSeedState } from '../data/seedData';

test('EVIDENCE_CATEGORIES defines all 3 standardized 5S photo categories', () => {
  assert.deepEqual(
    EVIDENCE_CATEGORIES.map((c) => c.id),
    ['overview', 'equipment', 'infrastructure'],
  );
  assert.match(EVIDENCE_CATEGORIES[0].label, /Tổng quan khu vực phụ trách/i);
  assert.match(EVIDENCE_CATEGORIES[1].label, /Thiết bị \/ Dụng cụ/i);
  assert.match(EVIDENCE_CATEGORIES[2].label, /Cơ sở hạ tầng/i);
  assert.match(EVIDENCE_CATEGORIES[2].hint, /Sàn, cửa ra vào, kính, bàn làm việc, bệ thí nghiệm/i);
});

test('normalizeEvidenceCategories falls back cleanly to legacy overview fields', () => {
  const normalized = normalizeEvidenceCategories({
    beforeImage: 'data:image/png;base64,OLD_BEFORE',
    afterImage: 'data:image/png;base64,OLD_AFTER',
    beforeCaption: 'Trước cũ',
    afterCaption: 'Sau cũ',
  });
  assert.equal(normalized.overview.beforeImage, 'data:image/png;base64,OLD_BEFORE');
  assert.equal(normalized.overview.afterImage, 'data:image/png;base64,OLD_AFTER');
  assert.equal(normalized.overview.beforeCaption, 'Trước cũ');
  assert.equal(normalized.equipment.beforeImage, '');
  assert.equal(normalized.infrastructure.afterImage, '');
});

test('hasAnyEvidencePhoto and countEvidencePhotos accurately count across all 3 categories', () => {
  const eqOnly = buildEvidenceEntry({
    id: '2026-12::a2',
    monthKey: '2026-12',
    areaId: 'a2',
    categories: {
      overview: createEmptyCategoryPhotos(),
      equipment: {
        beforeImage: 'data:image/png;base64,EQ1',
        afterImage: 'data:image/png;base64,EQ2',
        beforeCaption: 'Máy ly tâm trước 5S',
        afterCaption: 'Máy ly tâm sau 5S',
      },
      infrastructure: {
        beforeImage: 'data:image/png;base64,INF1',
        afterImage: '',
        beforeCaption: 'Bệ thí nghiệm',
        afterCaption: '',
      },
    },
    capturedAt: '2026-12-08',
    confirmer: 'Trưởng Labo A',
    notes: 'Cần bổ sung ảnh sau 5S cơ sở hạ tầng',
  });

  assert.equal(hasAnyEvidencePhoto(eqOnly), true);
  const counts = countEvidencePhotos(eqOnly);
  assert.equal(counts.uploadedSlots, 3);
  assert.equal(counts.totalSlots, 6);
  assert.equal(counts.completedPairs, 1);
  assert.equal(counts.perCategory.overview.count, 0);
  assert.equal(counts.perCategory.equipment.count, 2);
  assert.equal(counts.perCategory.infrastructure.count, 1);
});

test('stripEvidenceEvaluationFields & stripStateEvidenceEvaluation scrub Trưởng Labo data while keeping 3-category photos', () => {
  const seed = createSeedState();
  const keyA = '2026-12::area-line-a';
  assert.ok(seed.evidence[keyA].confirmer.length > 0);
  assert.ok(seed.evidence[keyA].notes.length > 0);

  const strippedSingle = stripEvidenceEvaluationFields(seed.evidence[keyA]);
  assert.equal(strippedSingle.confirmer, '');
  assert.equal(strippedSingle.notes, '');
  assert.ok(strippedSingle.categories?.equipment?.beforeImage);
  assert.ok(strippedSingle.categories?.infrastructure?.afterImage);

  const strippedState = stripStateEvidenceEvaluation(seed);
  for (const ev of Object.values(strippedState.evidence)) {
    assert.equal(ev.confirmer, '');
    assert.equal(ev.notes, '');
  }

  // Review-only entry should not be considered displayable to non-supervisors
  const reviewOnly = buildEvidenceEntry({
    id: '2026-12::a3',
    monthKey: '2026-12',
    areaId: 'a3',
    categories: {
      overview: createEmptyCategoryPhotos(),
      equipment: createEmptyCategoryPhotos(),
      infrastructure: createEmptyCategoryPhotos(),
    },
    confirmer: 'Trưởng Labo Secret',
    notes: 'Đánh giá nội bộ',
  });
  assert.equal(hasAnyEvidenceDisplayableContent(reviewOnly, false), false);
  assert.equal(hasAnyEvidenceDisplayableContent(reviewOnly, true), true);
});
