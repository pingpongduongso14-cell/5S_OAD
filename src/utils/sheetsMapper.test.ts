import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeedState, DEFAULT_MONTH_KEY } from '../data/seedData';
import {
  buildArchiveSheetRows,
  buildBhvsReportRows,
  buildDataSheetRows,
  buildEvidenceSheetRows,
  extractSpreadsheetId,
  parseArchiveSheetRows,
  parseDataSheetRows,
} from './sheetsMapper';

test('extractSpreadsheetId parses full Google Sheets URLs and raw IDs accurately', () => {
  assert.equal(
    extractSpreadsheetId(
      'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=0',
    ),
    '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms',
  );
  assert.equal(
    extractSpreadsheetId('1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'),
    '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms',
  );
  assert.equal(extractSpreadsheetId('   '), null);
  assert.equal(extractSpreadsheetId('https://example.com/not-a-sheet'), null);
  assert.equal(extractSpreadsheetId('short'), null);
});

test('DATA sheet rows round-trip preserves areas, frequencies, equipment, and assignees', () => {
  const seed = createSeedState();
  const rows = buildDataSheetRows(seed);

  assert.equal(rows[0][0], 'Mã khu vực');
  assert.equal(rows[0][5], 'Định kỳ');
  assert.equal(rows.length, seed.items.length + 1);

  const parsed = parseDataSheetRows(rows);
  assert.equal(parsed.areas.length, seed.areas.length);
  assert.equal(parsed.items.length, seed.items.length);
  assert.equal(parsed.areas[0].code, 'KV-01');
  assert.equal(parsed.items[0].equipment, seed.items[0].equipment);
  assert.equal(parsed.items[3].frequency, 'weekly');
  assert.equal(parsed.items[5].frequency, 'monthly');
});

test('LƯU TRỮ 5S archive rows round-trip preserves checked days and timestamps', () => {
  const seed = createSeedState();
  const rows = buildArchiveSheetRows(seed);
  assert.equal(rows.length, Object.keys(seed.checks).length + 1);

  const parsed = parseArchiveSheetRows(rows);
  const keyA = `${DEFAULT_MONTH_KEY}::area-line-a`;
  assert.ok(parsed.checks[keyA]);
  assert.equal(parsed.checks[keyA]['item-a1']?.['1'], true);
  assert.equal(parsed.checks[keyA]['item-a4']?.['4'], true);
  assert.ok(parsed.archiveMeta[keyA]?.updatedAt);
});

test('BHVS 002/1 report builder emits valid header, day symbols, and evidence footer', () => {
  const seed = createSeedState();
  const rows = buildBhvsReportRows(seed, DEFAULT_MONTH_KEY, 'area-line-a');

  assert.ok(rows[0][0].includes('BHVS 002/1'));
  // Row index 7 is the matrix column header: STT, Định kỳ, Vị trí/Thiết bị, Người thực hiện, 31 days, AE, AF
  const headerRow = rows[7];
  assert.equal(headerRow[0], 'STT');
  assert.equal(headerRow.length, 4 + 31 + 2);

  // First item (daily): Dec 6, 2026 is Sunday -> cell at index 4 + 5 = 9 must be '-'
  const firstItemRow = rows[8];
  assert.equal(firstItemRow[9], '-');
  // Dec 1, 2026 is Tuesday -> checked in seed -> '☑'
  assert.equal(firstItemRow[4], '☑');

  // 3 evidence categories emitted when includeEvaluation=true, and hidden when false
  const flatTextWithEval = rows.map((r) => r.join(' | ')).join('\n');
  assert.match(flatTextWithEval, /Tổng quan khu vực phụ trách/);
  assert.match(flatTextWithEval, /Thiết bị \/ Dụng cụ/);
  assert.match(flatTextWithEval, /Cơ sở hạ tầng/);
  assert.match(flatTextWithEval, /Xác nhận Trưởng Labo/);

  const redactedRows = buildBhvsReportRows(seed, DEFAULT_MONTH_KEY, 'area-line-a', false);
  const flatRedacted = redactedRows.map((r) => r.join(' | ')).join('\n');
  assert.equal(flatRedacted.includes('Xác nhận Trưởng Labo'), false);
  assert.equal(flatRedacted.includes('Ghi chú đánh giá'), false);

  const evRowsVisible = buildEvidenceSheetRows(seed, true);
  assert.ok(evRowsVisible[0].includes('Trưởng Labo xác nhận'));
  const evRowsHidden = buildEvidenceSheetRows(seed, false);
  assert.equal(evRowsHidden[0].includes('Trưởng Labo xác nhận'), false);
  assert.equal(evRowsHidden[0].includes('Ghi chú đánh giá'), false);
});

test('parseDataSheetRows guarantees unique area and item IDs even when sheet rows repeat Định kỳ', () => {
  const dirtyRows: string[][] = [
    ['Mã khu vực', 'Tên khu vực', 'Bộ phận', 'Phụ trách', 'ID Hạng mục', 'Định kỳ', 'Vị trí / Thiết bị', 'Người thực hiện'],
    ['Lò 1', 'Phòng Lò 1', 'Lab Hóa lý', 'An', 'Định kỳ', 'Hàng ngày', 'Cân phân tích 1', 'An'],
    ['Lò 1', 'Phòng Lò 1', 'Lab Hóa lý', 'An', 'Định kỳ', 'Hàng tuần', 'Tủ hút khí độc 2', 'An'],
    ['Lô 1', 'Phòng Lô 1', 'Lab Vi sinh', 'Bình', 'dup-id', 'Hàng ngày', 'Tủ cấy vi sinh', 'Bình'],
    ['Lô 1', 'Phòng Lô 1', 'Lab Vi sinh', 'Bình', 'dup-id', 'Hàng tháng', 'Nồi hấp tiệt trùng', 'Bình'],
  ];

  const parsed = parseDataSheetRows(dirtyRows);
  const areaIds = parsed.areas.map((a) => a.id);
  const itemIds = parsed.items.map((i) => i.id);

  assert.equal(new Set(areaIds).size, areaIds.length);
  assert.equal(new Set(itemIds).size, itemIds.length);
  assert.equal(itemIds.includes('Định kỳ'), false);
});

