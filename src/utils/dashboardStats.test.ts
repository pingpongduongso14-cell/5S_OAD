import test from 'node:test';
import assert from 'node:assert/strict';
import { computeDashboardVisualStats } from './dashboardStats';
import type { FiveSState } from '../types/fiveS';

function buildFixtureState(): FiveSState {
  return {
    areas: [
      { id: 'a1', code: 'KV-01', name: 'Phòng Hóa sinh', department: 'Labo', supervisor: 'Lan' },
      { id: 'a2', code: 'KV-02', name: 'Phòng Vi sinh', department: 'Labo', supervisor: 'Minh' },
    ],
    items: [
      { id: 'i1', areaId: 'a1', frequency: 'weekly', equipment: 'Tủ ấm 37°C', assignee: 'Hùng' },
      { id: 'i2', areaId: 'a1', frequency: 'monthly', equipment: 'Tổng vệ sinh trần', assignee: 'Hùng' },
      { id: 'i3', areaId: 'a2', frequency: 'weekly', equipment: 'Tủ an toàn sinh học', assignee: 'Trang' },
    ],
    checks: {
      // Dec 2026: Fridays are 4, 11, 18, 25; last day is 31
      '2026-12::a1': {
        i1: { '4': true, '11': true, '18': true, '25': true }, // 4/4 = 100% (pass)
        i2: { '31': false }, // 0/1 = 0% (fail)
      },
      '2026-12::a2': {
        i3: { '4': true, '11': true, '18': true }, // 3/4 = 75% (warning)
      },
    },
    archiveMeta: {},
    personnel: {},
    evidence: {
      '2026-12::a1': {
        id: '2026-12::a1',
        monthKey: '2026-12',
        areaId: 'a1',
        beforeImage: 'data:image/png;base64,AAA',
        afterImage: '',
        beforeCaption: '',
        afterCaption: '',
        confirmer: 'Lan',
        capturedAt: '2026-12-05',
        notes: '',
      },
    },
  };
}

test('computeDashboardVisualStats aggregates status distribution, frequency breakdown, area comparison and daily series', () => {
  const state = buildFixtureState();
  const stats = computeDashboardVisualStats(state, '2026-12');

  assert.equal(stats.scopeAreaCount, 2);
  assert.equal(stats.scopeItemCount, 3);
  assert.equal(stats.totalApplicable, 9); // 4 + 1 + 4
  assert.equal(stats.totalCompleted, 7); // 4 + 0 + 3
  assert.equal(stats.totalMissing, 2);
  assert.equal(stats.overallRate, 77.8);
  assert.equal(stats.overallStatus, 'warning');
  assert.equal(stats.evidenceAreasCount, 1);

  // Status distribution: 1 pass (i1), 1 warning (i3), 1 fail (i2), 0 pending
  const byStatus = Object.fromEntries(stats.statusDistribution.map((b) => [b.status, b.count]));
  assert.deepEqual(byStatus, { pass: 1, warning: 1, fail: 1, pending: 0 });

  // Attention items should list fail first (i2: 0%), then warning (i3: 75%)
  assert.deepEqual(
    stats.attentionItems.map((entry) => entry.item.id),
    ['i2', 'i3'],
  );

  // Frequency breakdown
  const weekly = stats.frequencyBreakdown.find((f) => f.frequency === 'weekly');
  const monthly = stats.frequencyBreakdown.find((f) => f.frequency === 'monthly');
  const daily = stats.frequencyBreakdown.find((f) => f.frequency === 'daily');
  assert.equal(weekly?.completed, 7);
  assert.equal(weekly?.totalApplicable, 8);
  assert.equal(weekly?.rate, 87.5);
  assert.equal(monthly?.completed, 0);
  assert.equal(monthly?.totalApplicable, 1);
  assert.equal(daily?.totalApplicable, 0);
  assert.equal(daily?.status, 'pending');

  // Daily series: Dec 4 (Fri) has 2/2 (100%), Dec 25 (Fri) has 1/2 (50%), Dec 31 has 0/1 (0%), Dec 6 (Sun) has 0/0
  assert.equal(stats.dailySeries.length, 31);
  const day4 = stats.dailySeries[3];
  const day25 = stats.dailySeries[24];
  const day31 = stats.dailySeries[30];
  const day6 = stats.dailySeries[5];

  assert.equal(day4.applicable, 2);
  assert.equal(day4.completed, 2);
  assert.equal(day4.rate, 100);
  assert.equal(day25.applicable, 2);
  assert.equal(day25.completed, 1);
  assert.equal(day25.rate, 50);
  assert.equal(day31.applicable, 1);
  assert.equal(day31.completed, 0);
  assert.equal(day31.rate, 0);
  assert.equal(day6.applicable, 0);
  assert.equal(day6.status, 'pending');

  assert.equal(stats.peakDay?.day, 4);
  assert.equal(stats.lowestApplicableDay?.day, 31);
});

test('computeDashboardVisualStats respects areaFilter and frequencyFilter accurately', () => {
  const state = buildFixtureState();

  const areaA1 = computeDashboardVisualStats(state, '2026-12', {
    areaFilter: 'a1',
    frequencyFilter: 'weekly',
  });
  assert.equal(areaA1.scopeAreaCount, 1);
  assert.equal(areaA1.scopeItemCount, 1);
  assert.equal(areaA1.overallRate, 100);
  assert.equal(areaA1.overallStatus, 'pass');
  assert.equal(areaA1.attentionItems.length, 0);
  assert.equal(areaA1.dailySeries[30].applicable, 0); // Monthly item excluded

  const emptyDaily = computeDashboardVisualStats(state, '2026-12', {
    areaFilter: 'all',
    frequencyFilter: 'daily',
  });
  assert.equal(emptyDaily.scopeItemCount, 0);
  assert.equal(emptyDaily.totalApplicable, 0);
  assert.equal(emptyDaily.overallStatus, 'pending');
  assert.equal(emptyDaily.peakDay, null);
  assert.equal(emptyDaily.lowestApplicableDay, null);
});
