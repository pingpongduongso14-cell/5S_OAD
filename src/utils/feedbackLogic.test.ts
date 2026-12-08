import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_FEEDBACK_EMAIL_SETTINGS,
  MAX_FEEDBACK_IMAGES,
  MAX_FEEDBACK_IMAGE_LENGTH,
  buildDepartmentHeadEmailDraft,
  buildGmailComposeUrl,
  buildMailtoUrl,
  computeFeedbackStats,
  filterFeedbackRecords,
  getCurrentLocalDateTimeInput,
  sanitizeFeedbackImages,
  validateFeedbackEmailSettings,
  validateFeedbackInput,
  type FeedbackInput,
  type FeedbackRecord,
} from './feedbackLogic';
import {
  canAccessFeedback,
  canCreateFeedback,
  canViewFeedbackContent,
  emailToDocId,
  validateAuthorizedUserInput,
} from './rbacLogic';

function makeValidInput(overrides: Partial<FeedbackInput> = {}): FeedbackInput {
  return {
    title: 'Tủ hóa chất chưa dán nhãn phân loại 5S',
    lab: 'Lab Hóa',
    areaId: 'area-qc-lab',
    areaCode: 'KV-03',
    areaName: 'Phòng Kiểm tra Chất lượng (QC Lab)',
    floor: 'Tầng 2',
    locationDetail: 'Phòng cân mẫu - Dãy tủ B2',
    reportedAt: '2026-12-07T09:30',
    description: 'Một số chai dung môi chưa sắp xếp đúng khay chống tràn và thiếu tem nhận diện.',
    severity: 'high',
    status: 'open',
    resolutionNote: '',
    images: ['data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/'],
    ...overrides,
  };
}

test('canViewFeedbackContent allows only admin & supervisor while canCreateFeedback allows all roles', () => {
  assert.equal(canAccessFeedback('admin'), true);
  assert.equal(canViewFeedbackContent('admin'), true);
  assert.equal(canViewFeedbackContent('supervisor'), true);
  assert.equal(canViewFeedbackContent(['supervisor', 'auditor']), true);
  assert.equal(canViewFeedbackContent(['admin', 'viewer']), true);
  assert.equal(canViewFeedbackContent('auditor'), false);
  assert.equal(canViewFeedbackContent('viewer'), false);
  assert.equal(canViewFeedbackContent(['auditor', 'viewer']), false);
  assert.equal(canViewFeedbackContent(null), false);

  assert.equal(canCreateFeedback('admin'), true);
  assert.equal(canCreateFeedback('supervisor'), true);
  assert.equal(canCreateFeedback('auditor'), true);
  assert.equal(canCreateFeedback('viewer'), true);
  assert.equal(canCreateFeedback(['auditor', 'viewer']), true);
  assert.equal(canCreateFeedback(null), false);
  assert.equal(canCreateFeedback([]), false);
});

test('validateFeedbackInput accepts valid feedback and trims whitespace', () => {
  const res = validateFeedbackInput(
    makeValidInput({
      title: '  Rò rỉ khay dung môi  ',
      lab: '  Lab Vi sinh  ',
      floor: '  Tầng 3  ',
    }),
  );
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.value.title, 'Rò rỉ khay dung môi');
    assert.equal(res.value.lab, 'Lab Vi sinh');
    assert.equal(res.value.floor, 'Tầng 3');
    assert.equal(res.value.images.length, 1);
  }
});

test('validateFeedbackInput rejects missing required fields, bad reportedAt, or oversized images', () => {
  assert.equal(validateFeedbackInput(makeValidInput({ title: '   ' })).ok, false);
  assert.equal(validateFeedbackInput(makeValidInput({ lab: '' })).ok, false);
  assert.equal(validateFeedbackInput(makeValidInput({ areaId: '../bad' })).ok, false);
  assert.equal(validateFeedbackInput(makeValidInput({ floor: '' })).ok, false);
  assert.equal(validateFeedbackInput(makeValidInput({ reportedAt: 'invalid-date' })).ok, false);
  assert.equal(validateFeedbackInput(makeValidInput({ description: '' })).ok, false);
  assert.equal(
    validateFeedbackInput(
      makeValidInput({
        images: [
          'data:image/jpeg;base64,a',
          'data:image/jpeg;base64,b',
          'data:image/jpeg;base64,c',
          'data:image/jpeg;base64,d',
        ],
      }),
    ).ok,
    false,
  );
  assert.equal(
    validateFeedbackInput(
      makeValidInput({
        images: [`data:image/jpeg;base64,${'x'.repeat(MAX_FEEDBACK_IMAGE_LENGTH + 1)}`],
      }),
    ).ok,
    false,
  );
});

test('sanitizeFeedbackImages rejects unsafe protocols and caps array length', () => {
  const sanitized = sanitizeFeedbackImages([
    'javascript:alert(1)',
    'data:image/jpeg;base64,abc',
    'data:image/png;base64,def',
    'https://example.com/photo.jpg',
    'data:image/webp;base64,ghi',
  ]);
  assert.equal(sanitized.length, MAX_FEEDBACK_IMAGES);
  assert.equal(sanitized[0], 'data:image/jpeg;base64,abc');
});

test('filterFeedbackRecords and computeFeedbackStats filter and aggregate accurately', () => {
  const records: FeedbackRecord[] = [
    {
      id: 'fb-1',
      ...makeValidInput({
        lab: 'Lab Hóa',
        floor: 'Tầng 2',
        status: 'open',
        severity: 'high',
      }),
      reporterId: 'u1',
      reporterName: 'Lê Hoàng Nam',
      updatedBy: 'u1',
    },
    {
      id: 'fb-2',
      ...makeValidInput({
        title: 'Dụng cụ chưa treo đúng shadow board',
        lab: 'Lab Vi sinh',
        areaId: 'area-line-a',
        areaCode: 'KV-01',
        floor: 'Tầng 1',
        status: 'resolved',
        severity: 'low',
      }),
      reporterId: 'u2',
      reporterName: 'Quản trị hệ thống',
      updatedBy: 'u2',
    },
  ];

  const stats = computeFeedbackStats(records);
  assert.equal(stats.total, 2);
  assert.equal(stats.open, 1);
  assert.equal(stats.resolved, 1);
  assert.equal(stats.highSeverityOpen, 1);

  const byFloor = filterFeedbackRecords(records, {
    query: '',
    areaId: 'all',
    lab: 'all',
    floor: 'Tầng 1',
    status: 'all',
    severity: 'all',
  });
  assert.equal(byFloor.length, 1);
  assert.equal(byFloor[0].id, 'fb-2');

  const byQuery = filterFeedbackRecords(records, {
    query: 'shadow board',
    areaId: 'all',
    lab: 'all',
    floor: 'all',
    status: 'all',
    severity: 'all',
  });
  assert.equal(byQuery.length, 1);
  assert.equal(byQuery[0].id, 'fb-2');

  const formatted = getCurrentLocalDateTimeInput(new Date(2026, 11, 7, 8, 5));
  assert.equal(formatted, '2026-12-07T08:05');
});

test('company email accounts (e.g. vutha@case-smq.vn) pass RBAC, email settings, and mailto draft builders', () => {
  assert.equal(emailToDocId('VuTha@CASE-SMQ.vn'), 'vutha_case-smq_vn');

  const userRes = validateAuthorizedUserInput({
    email: 'vutha@case-smq.vn',
    displayName: 'Vũ Thị Hà',
    department: 'Trưởng phòng QA/Lab',
    role: 'supervisor',
    roles: ['supervisor'],
    status: 'active',
    note: 'Email công ty Trưởng phòng',
  });
  assert.equal(userRes.ok, true);

  const settingsOk = validateFeedbackEmailSettings({
    departmentHeadName: 'Trưởng phòng QA',
    departmentHeadEmail: '  VuTha@case-smq.vn ',
    ccEmails: 'giam.sat@case-smq.vn, qa@case-smq.vn',
  });
  assert.equal(settingsOk.ok, true);
  if (settingsOk.ok) {
    assert.equal(settingsOk.value.departmentHeadEmail, 'vutha@case-smq.vn');
    assert.equal(settingsOk.value.ccEmails, 'giam.sat@case-smq.vn, qa@case-smq.vn');
  }

  assert.equal(
    validateFeedbackEmailSettings({
      departmentHeadName: 'Trưởng phòng',
      departmentHeadEmail: 'not-an-email',
      ccEmails: '',
    }).ok,
    false,
  );

  const draft = buildDepartmentHeadEmailDraft(
    {
      ...makeValidInput({ notifyEmail: 'vutha@case-smq.vn' }),
      reporterName: 'Nguyễn Minh Tuấn',
    },
    DEFAULT_FEEDBACK_EMAIL_SETTINGS,
    'https://ais-pre.example.run.app/?app=5S_OAD',
  );
  assert.equal(draft.to, 'vutha@case-smq.vn');
  assert.match(draft.subject, /\[5S_OAD\]\[Khẩn cấp\]/);
  assert.match(draft.body, /Kính gửi Trưởng phòng,/);
  assert.match(draft.body, /Lab Hóa/);
  assert.match(draft.body, /Tầng 2/);
  assert.match(draft.body, /Nguyễn Minh Tuấn/);

  const mailto = buildMailtoUrl(draft);
  assert.ok(mailto.startsWith('mailto:vutha%40case-smq.vn?subject='));

  const gmailUrl = buildGmailComposeUrl(draft);
  assert.ok(gmailUrl.startsWith('https://mail.google.com/mail/?view=cm&fs=1&to=vutha%40case-smq.vn'));
});

