import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAreaCompliance,
  computeItemCompliance,
  computeSystemCompliance,
  getApplicableDays,
  getDaysInMonth,
  getWeekdayShort,
  isDayApplicable,
  parseAreaChecksJson,
  serializeAreaChecksJson,
  sortAreasByCode,
  validateAreaInput,
  validateChecklistItemInput,
} from './fiveSLogic';
import type { Area, ChecklistItem, FiveSState } from '../types/fiveS';

test('calendar rules match BHVS 002/1 operational rule 4 for December 2026', () => {
  assert.equal(getDaysInMonth(2026, 12), 31);
  // Dec 4, 2026 is Friday (T6); Dec 6, 2026 is Sunday (CN); Dec 31, 2026 is Thursday (T5)
  assert.equal(getWeekdayShort(2026, 12, 4), 'T6');
  assert.equal(getWeekdayShort(2026, 12, 6), 'CN');
  assert.equal(getWeekdayShort(2026, 12, 31), 'T5');

  // Daily: Mon-Sat applicable, Sunday not applicable
  assert.equal(isDayApplicable('daily', 2026, 12, 3), true);
  assert.equal(isDayApplicable('daily', 2026, 12, 6), false);
  const dailyDays = getApplicableDays('daily', 2026, 12);
  assert.equal(dailyDays.length, 27); // 31 days - 4 Sundays (6, 13, 20, 27)

  // Weekly: Fridays (T6) only -> Dec 4, 11, 18, 25
  assert.deepEqual(getApplicableDays('weekly', 2026, 12), [4, 11, 18, 25]);
  assert.equal(isDayApplicable('weekly', 2026, 12, 4), true);
  assert.equal(isDayApplicable('weekly', 2026, 12, 3), false);

  // Monthly: last day of month only -> Dec 31
  assert.deepEqual(getApplicableDays('monthly', 2026, 12), [31]);
  assert.equal(isDayApplicable('monthly', 2026, 12, 31), true);
  assert.equal(isDayApplicable('monthly', 2026, 12, 30), false);
});

test('item compliance ignores non-applicable days and computes accurate rates and status', () => {
  const weeklyItem: ChecklistItem = {
    id: 'item-w1',
    areaId: 'area-1',
    frequency: 'weekly',
    equipment: 'Vệ sinh tủ điện điều khiển',
    assignee: 'Trần Văn Minh',
  };

  // Even if day 3 (non-Friday) were somehow marked true, it must be ignored
  const checks = {
    'item-w1': { '3': true, '4': true, '11': true, '18': true },
  };

  const fullMonth = computeItemCompliance(weeklyItem, checks, 2026, 12);
  assert.equal(fullMonth.totalApplicable, 4);
  assert.equal(fullMonth.completed, 3);
  assert.equal(fullMonth.rate, 75);
  assert.equal(fullMonth.status, 'warning');

  const withAllFour = computeItemCompliance(
    weeklyItem,
    { 'item-w1': { '4': true, '11': true, '18': true, '25': true } },
    2026,
    12,
  );
  assert.equal(withAllFour.rate, 100);
  assert.equal(withAllFour.status, 'pass');
});

test('area and system compliance aggregate across frequencies accurately', () => {
  const areas: Area[] = [
    { id: 'a1', code: 'KV-01', name: 'Xưởng A', department: 'Sản xuất', supervisor: 'A' },
  ];
  const items: ChecklistItem[] = [
    { id: 'i1', areaId: 'a1', frequency: 'weekly', equipment: 'Kệ dụng cụ', assignee: 'Lan' },
    { id: 'i2', areaId: 'a1', frequency: 'monthly', equipment: 'Tổng vệ sinh trần', assignee: 'Hùng' },
  ];
  const checks = {
    '2026-12::a1': {
      i1: { '4': true, '11': true, '18': true, '25': true },
      i2: { '31': true },
    },
  };

  const areaRes = computeAreaCompliance(items, checks['2026-12::a1'], 2026, 12);
  assert.equal(areaRes.totalApplicable, 5);
  assert.equal(areaRes.completed, 5);
  assert.equal(areaRes.rate, 100);
  assert.equal(areaRes.status, 'pass');

  const state: FiveSState = {
    areas,
    items,
    checks,
    archiveMeta: {},
    personnel: {},
    evidence: {},
  };
  const sysRes = computeSystemCompliance(state, '2026-12');
  assert.equal(sysRes.areasMeetingTarget, 1);
  assert.equal(sysRes.rate, 100);
});

test('JSON archive serialization and parsing round-trips cleanly and rejects invalid JSON', () => {
  const input = {
    'item-2': { '1': true, '5': false, '12': true },
    'item-1': { '4': true },
  };
  const json = serializeAreaChecksJson('area-1', '2026-12', input);
  const parsed = parseAreaChecksJson(json);

  assert.equal(parsed.valid, true);
  assert.deepEqual(parsed.checksMap, {
    'item-1': { '4': true },
    'item-2': { '1': true, '12': true },
  });

  const broken = parseAreaChecksJson('{bad json');
  assert.equal(broken.valid, false);
  assert.ok(broken.error);
});

test('form validation rejects empty required fields and duplicate area codes/names', () => {
  const existing: Area[] = [
    { id: 'a1', code: 'KV-01', name: 'Xưởng Line A', department: 'Sản xuất', supervisor: 'Nam' },
  ];

  const dupCode = validateAreaInput(
    { code: 'kv-01', name: 'Kho B', department: 'Kho vận', supervisor: 'Hoa' },
    existing,
  );
  assert.equal(dupCode.valid, false);
  assert.ok(dupCode.errors.code);

  const emptyItem = validateChecklistItemInput({
    areaId: 'a1',
    frequency: 'daily',
    equipment: '   ',
    assignee: '',
  });
  assert.equal(emptyItem.valid, false);
  assert.ok(emptyItem.errors.equipment);
  assert.ok(emptyItem.errors.assignee);
});

test('sortAreasByCode sorts KV areas numerically from 01 to 19', () => {
  const shuffled: Area[] = [
    { id: '19', code: 'KV-19', name: 'Khu 19', department: 'Hóa', supervisor: 'THAVŨ' },
    { id: '2', code: 'KV-02', name: 'Khu 2', department: 'Sinh', supervisor: 'THAVŨ' },
    { id: '10', code: 'KV-10', name: 'Khu 10', department: 'Hóa', supervisor: 'THAVŨ' },
    { id: '1', code: 'KV-01', name: 'Khu 1', department: 'Sinh', supervisor: 'THAVŨ' },
    { id: '3', code: 'KV 3', name: 'Khu 3', department: 'Sinh', supervisor: 'THAVŨ' },
    { id: '11', code: 'KV11', name: 'Khu 11', department: 'Hóa', supervisor: 'THAVŨ' },
    { id: 'other', code: 'KHO-A', name: 'Kho A', department: 'Hóa', supervisor: 'THAVŨ' },
  ];

  const sorted = sortAreasByCode(shuffled);
  assert.deepEqual(
    sorted.map((a) => a.code),
    ['KV-01', 'KV-02', 'KV 3', 'KV-10', 'KV11', 'KV-19', 'KHO-A'],
  );
});

