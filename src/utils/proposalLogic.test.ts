import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PROPOSAL_CATEGORY_META,
  buildProposalEmailDraft,
  computeProposalStats,
  filterProposalRecords,
  validateProposalInput,
  type ProposalInput,
  type ProposalRecord,
} from './proposalLogic';

const BASE_PROPOSAL: ProposalInput = {
  title: 'Điều chuyển phụ trách KV-03 và rút gọn bước đối chiếu cuối ca',
  category: 'area_change',
  priority: 'high',
  status: 'submitted',
  areaId: 'area-qc-lab',
  areaCode: 'KV-03',
  areaName: 'Phòng Kiểm tra Chất lượng (QC Lab)',
  proposedAreaChange: 'Đề xuất bổ sung nhân sự ca chiều phụ trách KV-03 thay cho KV-01.',
  processImprovement: 'Gộp bước kiểm tra tủ dụng cụ cuối ngày trực tiếp vào phiếu điện tử BHVS 002/1.',
  proposedSolution: 'Gắn bảng QR mã khu vực ngay cửa ra vào để mở nhanh phiếu trên điện thoại.',
  expectedBenefit: 'Giảm 15 phút tổng hợp mỗi ngày và nâng tỷ lệ đạt chuẩn >= 95%.',
  reviewNote: '',
  recipientEmail: 'vutha@case-smq.vn',
  images: [],
  submittedAt: '2026-12-08T09:15',
};

test('validateProposalInput accepts valid proposal and trims fields cleanly', () => {
  const res = validateProposalInput({
    ...BASE_PROPOSAL,
    title: '  Đề xuất mới  ',
    recipientEmail: '  TruongPhong@gmail.com  ',
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.value.title, 'Đề xuất mới');
    assert.equal(res.value.recipientEmail, 'truongphong@gmail.com');
  }
});

test('validateProposalInput enforces category-specific content and valid Department Head email', () => {
  const missingAreaText = validateProposalInput({
    ...BASE_PROPOSAL,
    category: 'area_change',
    proposedAreaChange: '   ',
  });
  assert.equal(missingAreaText.ok, false);

  const missingProcessText = validateProposalInput({
    ...BASE_PROPOSAL,
    category: 'process_improvement',
    processImprovement: '',
  });
  assert.equal(missingProcessText.ok, false);

  const missingSolutionText = validateProposalInput({
    ...BASE_PROPOSAL,
    category: 'solution_proposal',
    proposedSolution: '',
  });
  assert.equal(missingSolutionText.ok, false);

  const missingAllContent = validateProposalInput({
    ...BASE_PROPOSAL,
    category: 'other',
    proposedAreaChange: '',
    processImprovement: '',
    proposedSolution: '',
    expectedBenefit: '',
  });
  assert.equal(missingAllContent.ok, false);

  const badEmail = validateProposalInput({
    ...BASE_PROPOSAL,
    recipientEmail: 'khong-phai-email',
  });
  assert.equal(badEmail.ok, false);
});

test('buildProposalEmailDraft includes all proposal sections for Department Head email', () => {
  const draft = buildProposalEmailDraft(
    {
      ...BASE_PROPOSAL,
      proposerName: 'Nguyễn Minh Tuấn',
    },
    {
      departmentHeadName: 'Trưởng phòng QA/QC',
      departmentHeadEmail: 'vutha@case-smq.vn',
      ccEmails: 'supervisor@case-smq.vn',
    },
    'https://5s.example.app',
  );

  assert.equal(draft.to, 'vutha@case-smq.vn');
  assert.equal(draft.cc, 'supervisor@case-smq.vn');
  assert.ok(draft.subject.includes(PROPOSAL_CATEGORY_META.area_change.label));
  assert.ok(draft.subject.includes('KV-03'));
  assert.ok(draft.body.includes('1. Đề xuất thay đổi khu vực phụ trách:'));
  assert.ok(draft.body.includes(BASE_PROPOSAL.proposedAreaChange));
  assert.ok(draft.body.includes('2. Cải tiến quy trình thực hiện:'));
  assert.ok(draft.body.includes(BASE_PROPOSAL.processImprovement));
  assert.ok(draft.body.includes('3. Đề xuất giải pháp cụ thể:'));
  assert.ok(draft.body.includes(BASE_PROPOSAL.proposedSolution));
  assert.ok(draft.body.includes('4. Hiệu quả kỳ vọng / Lý do đề xuất:'));
  assert.ok(draft.body.includes(BASE_PROPOSAL.expectedBenefit));
  assert.ok(draft.body.includes('https://5s.example.app'));
});

test('filterProposalRecords and computeProposalStats filter and count accurately', () => {
  const items: ProposalRecord[] = [
    {
      ...BASE_PROPOSAL,
      id: 'p1',
      status: 'submitted',
      proposerId: 'u1',
      proposerName: 'Tuấn',
      updatedBy: 'u1',
    },
    {
      ...BASE_PROPOSAL,
      id: 'p2',
      title: 'Tối ưu lịch vệ sinh thứ 6',
      category: 'process_improvement',
      status: 'reviewing',
      areaId: 'area-line-a',
      areaCode: 'KV-01',
      proposerId: 'u2',
      proposerName: 'Hà',
      updatedBy: 'u2',
    },
    {
      ...BASE_PROPOSAL,
      id: 'p3',
      title: 'Khay định vị dụng cụ CNC',
      category: 'solution_proposal',
      status: 'approved',
      areaId: 'area-line-a',
      areaCode: 'KV-01',
      proposerId: 'u1',
      proposerName: 'Tuấn',
      updatedBy: 'admin1',
    },
  ];

  const stats = computeProposalStats(items);
  assert.deepEqual(stats, {
    total: 3,
    submitted: 1,
    reviewing: 1,
    approvedOrImplemented: 1,
  });

  assert.equal(
    filterProposalRecords(items, {
      query: 'CNC',
      category: 'all',
      status: 'all',
      areaId: 'all',
    }).length,
    1,
  );
  assert.equal(
    filterProposalRecords(items, {
      query: '',
      category: 'process_improvement',
      status: 'reviewing',
      areaId: 'area-line-a',
    }).length,
    1,
  );
});
