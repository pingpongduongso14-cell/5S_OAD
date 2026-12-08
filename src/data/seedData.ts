import type { Area, AreaChecksMap, ChecklistItem, FiveSState } from '../types/fiveS';
import { createStorageKey, getApplicableDays } from '../utils/fiveSLogic';

export const DEFAULT_MONTH_KEY = '2026-12';
export const DEFAULT_SELECTED_DAY = 3; // Thursday, Dec 3, 2026

function encodeSvg(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Generates clean, domain-authentic industrial 5S inspection illustration data URIs
 * so pre-seeded Before/After evidence cards render reliably without external image URLs.
 */
function makeInspectionSvg(opts: {
  variant: 'before' | 'after';
  zoneTitle: string;
  subLabel: string;
  accent: string;
}): string {
  const { variant, accent } = opts;
  const zoneTitle = escapeXml(opts.zoneTitle);
  const subLabel = escapeXml(opts.subLabel);
  const isBefore = variant === 'before';
  const bg = isBefore ? '#F1F5F9' : '#F0FDFA';
  const floor = isBefore ? '#E2E8F0' : '#CCFBF1';
  const wallGrid = isBefore ? '#CBD5E1' : '#99F6E4';
  const tagBg = isBefore ? '#B45309' : '#0F766E';
  const tagText = isBefore ? 'TRƯỚC 5S' : 'SAU 5S';

  const objectsSvg = isBefore
    ? `
      <!-- Cluttered shelf & scattered tools -->
      <rect x="64" y="96" width="210" height="148" rx="4" fill="#FFFFFF" stroke="#94A3B8" stroke-width="2"/>
      <line x1="64" y1="145" x2="274" y2="145" stroke="#94A3B8" stroke-width="2"/>
      <line x1="64" y1="194" x2="274" y2="194" stroke="#94A3B8" stroke-width="2"/>
      <rect x="78" y="114" width="46" height="28" rx="2" fill="#CBD5E1" transform="rotate(-7 101 128)"/>
      <rect x="134" y="108" width="54" height="34" rx="2" fill="#94A3B8" transform="rotate(6 161 125)"/>
      <rect x="200" y="116" width="44" height="26" rx="2" fill="#F59E0B" opacity="0.7" transform="rotate(-11 222 129)"/>
      <rect x="82" y="158" width="60" height="32" rx="2" fill="#64748B" transform="rotate(4 112 174)"/>
      <rect x="155" y="164" width="38" height="26" rx="2" fill="#CBD5E1" transform="rotate(-9 174 177)"/>
      <!-- Loose floor boxes / aisle obstruction -->
      <rect x="315" y="196" width="84" height="58" rx="3" fill="#D97706" opacity="0.28" stroke="#B45309" stroke-width="2" transform="rotate(-4 357 225)"/>
      <rect x="412" y="210" width="68" height="44" rx="3" fill="#94A3B8" opacity="0.5" stroke="#64748B" stroke-width="2" transform="rotate(7 446 232)"/>
      <path d="M292 252 L530 252" stroke="#B45309" stroke-width="2" stroke-dasharray="6 6"/>
      <circle cx="356" cy="148" r="24" fill="#FEF3C7" stroke="#D97706" stroke-width="2"/>
      <path d="M356 138 v12 M356 156 v3" stroke="#B45309" stroke-width="3" stroke-linecap="round"/>
    `
    : `
      <!-- Organized shadow-board shelf & marked floor lanes -->
      <rect x="64" y="96" width="210" height="148" rx="4" fill="#FFFFFF" stroke="#0F766E" stroke-width="2"/>
      <line x1="64" y1="145" x2="274" y2="145" stroke="#0F766E" stroke-width="1.5"/>
      <line x1="64" y1="194" x2="274" y2="194" stroke="#0F766E" stroke-width="1.5"/>
      <rect x="78" y="114" width="52" height="26" rx="2" fill="${accent}" opacity="0.85"/>
      <rect x="142" y="114" width="52" height="26" rx="2" fill="${accent}" opacity="0.65"/>
      <rect x="206" y="114" width="52" height="26" rx="2" fill="${accent}" opacity="0.45"/>
      <rect x="78" y="163" width="52" height="26" rx="2" fill="#0F766E" opacity="0.2"/>
      <rect x="142" y="163" width="52" height="26" rx="2" fill="#0F766E" opacity="0.2"/>
      <rect x="206" y="163" width="52" height="26" rx="2" fill="#0F766E" opacity="0.2"/>
      <rect x="78" y="210" width="84" height="24" rx="2" fill="#CCFBF1" stroke="#0F766E" stroke-width="1.5"/>
      <rect x="174" y="210" width="84" height="24" rx="2" fill="#CCFBF1" stroke="#0F766E" stroke-width="1.5"/>
      <!-- Clean labeled staging area -->
      <rect x="318" y="176" width="188" height="68" rx="4" fill="#FFFFFF" stroke="#0F766E" stroke-width="2"/>
      <rect x="334" y="194" width="68" height="36" rx="2" fill="#0D9488" opacity="0.18" stroke="#0F766E" stroke-width="1.5"/>
      <rect x="420" y="194" width="68" height="36" rx="2" fill="#0D9488" opacity="0.18" stroke="#0F766E" stroke-width="1.5"/>
      <line x1="296" y1="252" x2="534" y2="252" stroke="#0F766E" stroke-width="3"/>
      <circle cx="412" cy="128" r="24" fill="#CCFBF1" stroke="#0F766E" stroke-width="2"/>
      <path d="M401 128 l7 7 l15 -15" fill="none" stroke="#0F766E" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    `;

  return encodeSvg(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 340" width="600" height="340">
      <rect width="600" height="340" fill="${bg}"/>
      <rect x="0" y="244" width="600" height="96" fill="${floor}"/>
      <g stroke="${wallGrid}" stroke-width="1" opacity="0.55">
        <line x1="0" y1="70" x2="600" y2="70"/>
        <line x1="0" y1="130" x2="600" y2="130"/>
        <line x1="0" y1="190" x2="600" y2="190"/>
        <line x1="150" y1="0" x2="150" y2="244"/>
        <line x1="300" y1="0" x2="300" y2="244"/>
        <line x1="450" y1="0" x2="450" y2="244"/>
      </g>
      ${objectsSvg}
      <rect x="24" y="20" width="106" height="28" rx="4" fill="${tagBg}"/>
      <text x="77" y="39" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="12" font-weight="700" letter-spacing="0.6">${tagText}</text>
      <text x="24" y="294" fill="#0F172A" font-family="sans-serif" font-size="16" font-weight="700">${zoneTitle}</text>
      <text x="24" y="316" fill="#475569" font-family="sans-serif" font-size="12">${subLabel}</text>
    </svg>
  `);
}

function buildSeedChecks(
  items: ChecklistItem[],
  year: number,
  month: number,
  completionProfile: Record<string, number>,
): AreaChecksMap {
  const map: AreaChecksMap = {};
  for (const item of items) {
    const applicable = getApplicableDays(item.frequency, year, month);
    const ratio = completionProfile[item.id] ?? 0.85;
    const countToCheck = Math.round(applicable.length * ratio);
    const dayMap: Record<string, boolean> = {};
    for (let i = 0; i < countToCheck && i < applicable.length; i++) {
      dayMap[String(applicable[i])] = true;
    }
    map[item.id] = dayMap;
  }
  return map;
}

export function createSeedState(): FiveSState {
  const areas: Area[] = [
    {
      id: 'area-line-a',
      code: 'KV-01',
      name: 'Xưởng Sản xuất – Line A',
      department: 'Khối Sản xuất',
      supervisor: 'Nguyễn Minh Quân',
    },
    {
      id: 'area-warehouse',
      code: 'KV-02',
      name: 'Kho Nguyên vật liệu & Thành phẩm',
      department: 'Khối Kho vận',
      supervisor: 'Trần Thị Thu Hà',
    },
    {
      id: 'area-qc-lab',
      code: 'KV-03',
      name: 'Phòng Kiểm tra Chất lượng (QC Lab)',
      department: 'Phòng QA/QC',
      supervisor: 'Lê Hoàng Phúc',
    },
    {
      id: 'area-office',
      code: 'KV-04',
      name: 'Khu vực Văn phòng & Hành chính',
      department: 'Hành chính – Nhân sự',
      supervisor: 'Phạm Ngọc Lan',
    },
  ];

  const items: ChecklistItem[] = [
    // KV-01: Xưởng Sản xuất – Line A (6 items)
    {
      id: 'item-a1',
      areaId: 'area-line-a',
      frequency: 'daily',
      equipment: 'Băng tải chính & bàn thao tác lắp ráp số 1–4',
      assignee: 'Nguyễn Văn Hùng',
    },
    {
      id: 'item-a2',
      areaId: 'area-line-a',
      frequency: 'daily',
      equipment: 'Sàn khu vực sản xuất, lối đi an toàn & vạch kẻ 5S',
      assignee: 'Đỗ Thị Mai',
    },
    {
      id: 'item-a3',
      areaId: 'area-line-a',
      frequency: 'daily',
      equipment: 'Bảng treo dụng cụ (Shadow board) & thùng phân loại phế liệu',
      assignee: 'Nguyễn Văn Hùng',
    },
    {
      id: 'item-a4',
      areaId: 'area-line-a',
      frequency: 'weekly',
      equipment: 'Vệ sinh tủ điện điều khiển, lọc khí & vỏ máy ép',
      assignee: 'Trần Quốc Bảo',
    },
    {
      id: 'item-a5',
      areaId: 'area-line-a',
      frequency: 'weekly',
      equipment: 'Kiểm tra nhãn nhận diện khay bán thành phẩm & kệ trung chuyển',
      assignee: 'Đỗ Thị Mai',
    },
    {
      id: 'item-a6',
      areaId: 'area-line-a',
      frequency: 'monthly',
      equipment: 'Tổng vệ sinh máng đèn, quạt thông gió & đánh giá lại vạch sơn sàn',
      assignee: 'Nguyễn Minh Quân',
    },

    // KV-02: Kho Nguyên vật liệu & Thành phẩm (5 items)
    {
      id: 'item-w1',
      areaId: 'area-warehouse',
      frequency: 'daily',
      equipment: 'Khu vực xuất nhập hàng (Dock) & sàn lối xe nâng',
      assignee: 'Võ Thành Danh',
    },
    {
      id: 'item-w2',
      areaId: 'area-warehouse',
      frequency: 'daily',
      equipment: 'Sắp xếp pallet đúng ô quy định, không lấn vạch vàng',
      assignee: 'Lý Công Tuấn',
    },
    {
      id: 'item-w3',
      areaId: 'area-warehouse',
      frequency: 'weekly',
      equipment: 'Vệ sinh kệ Rack tầng 1–3 & kiểm tra thẻ kho (Bin card)',
      assignee: 'Võ Thành Danh',
    },
    {
      id: 'item-w4',
      areaId: 'area-warehouse',
      frequency: 'weekly',
      equipment: 'Kiểm tra khu vực hàng cách ly (NG) & khu vực chờ kiểm',
      assignee: 'Trần Thị Thu Hà',
    },
    {
      id: 'item-w5',
      areaId: 'area-warehouse',
      frequency: 'monthly',
      equipment: 'Tổng vệ sinh kho, kiểm tra cửa cuốn & lưới chống côn trùng',
      assignee: 'Lý Công Tuấn',
    },

    // KV-03: Phòng QC Lab (5 items)
    {
      id: 'item-q1',
      areaId: 'area-qc-lab',
      frequency: 'daily',
      equipment: 'Bàn thí nghiệm, cân phân tích & dụng cụ đo kiểm',
      assignee: 'Bùi Thị Thanh Tâm',
    },
    {
      id: 'item-q2',
      areaId: 'area-qc-lab',
      frequency: 'daily',
      equipment: 'Tủ lưu mẫu đối chứng & sắp xếp hồ sơ kiểm định trong ngày',
      assignee: 'Ngô Đức Anh',
    },
    {
      id: 'item-q3',
      areaId: 'area-qc-lab',
      frequency: 'weekly',
      equipment: 'Vệ sinh tủ hút khí độc, máy đo độ ẩm & thiết bị quang học',
      assignee: 'Bùi Thị Thanh Tâm',
    },
    {
      id: 'item-q4',
      areaId: 'area-qc-lab',
      frequency: 'weekly',
      equipment: 'Kiểm tra nhãn hạn dùng hóa chất & nhật ký hiệu chuẩn',
      assignee: 'Lê Hoàng Phúc',
    },
    {
      id: 'item-q5',
      areaId: 'area-qc-lab',
      frequency: 'monthly',
      equipment: 'Tổng vệ sinh phòng sạch QC, kiểm tra áp suất & bộ lọc HEPA',
      assignee: 'Lê Hoàng Phúc',
    },

    // KV-04: Văn phòng & Hành chính (5 items)
    {
      id: 'item-o1',
      areaId: 'area-office',
      frequency: 'daily',
      equipment: 'Bàn làm việc cá nhân, dây cáp gọn gàng & tắt thiết bị cuối ca',
      assignee: 'Hoàng Minh Thư',
    },
    {
      id: 'item-o2',
      areaId: 'area-office',
      frequency: 'daily',
      equipment: 'Khu vực máy in, quầy tiếp đón & khu vực pantry chung',
      assignee: 'Đinh Gia Huy',
    },
    {
      id: 'item-o3',
      areaId: 'area-office',
      frequency: 'weekly',
      equipment: 'Sắp xếp tủ hồ sơ hành chính, dán gáy phân loại theo quý',
      assignee: 'Hoàng Minh Thư',
    },
    {
      id: 'item-o4',
      areaId: 'area-office',
      frequency: 'weekly',
      equipment: 'Vệ sinh phòng họp, bảng trắng & thiết bị trình chiếu',
      assignee: 'Đinh Gia Huy',
    },
    {
      id: 'item-o5',
      areaId: 'area-office',
      frequency: 'monthly',
      equipment: 'Thanh lọc tài liệu hết hạn lưu trữ & tổng vệ sinh tủ kho văn phòng phẩm',
      assignee: 'Phạm Ngọc Lan',
    },
  ];

  const keyA = createStorageKey(DEFAULT_MONTH_KEY, 'area-line-a');
  const keyW = createStorageKey(DEFAULT_MONTH_KEY, 'area-warehouse');
  const keyQ = createStorageKey(DEFAULT_MONTH_KEY, 'area-qc-lab');
  const keyO = createStorageKey(DEFAULT_MONTH_KEY, 'area-office');

  // Realistic varied compliance across areas for 2026-12:
  // Line A (~92% Pass), QC Lab (~94% Pass), Warehouse (~78% Warning), Office (~66% Fail)
  const checks: Record<string, AreaChecksMap> = {
    [keyA]: buildSeedChecks(
      items.filter((i) => i.areaId === 'area-line-a'),
      2026,
      12,
      {
        'item-a1': 0.93,
        'item-a2': 0.93,
        'item-a3': 0.89,
        'item-a4': 1.0,
        'item-a5': 1.0,
        'item-a6': 1.0,
      },
    ),
    [keyW]: buildSeedChecks(
      items.filter((i) => i.areaId === 'area-warehouse'),
      2026,
      12,
      {
        'item-w1': 0.81,
        'item-w2': 0.74,
        'item-w3': 0.75,
        'item-w4': 1.0,
        'item-w5': 1.0,
      },
    ),
    [keyQ]: buildSeedChecks(
      items.filter((i) => i.areaId === 'area-qc-lab'),
      2026,
      12,
      {
        'item-q1': 0.96,
        'item-q2': 0.93,
        'item-q3': 1.0,
        'item-q4': 1.0,
        'item-q5': 1.0,
      },
    ),
    [keyO]: buildSeedChecks(
      items.filter((i) => i.areaId === 'area-office'),
      2026,
      12,
      {
        'item-o1': 0.7,
        'item-o2': 0.63,
        'item-o3': 0.75,
        'item-o4': 0.5,
        'item-o5': 0.0,
      },
    ),
  };

  const nowIso = '2026-12-03T16:45:00.000Z';

  return {
    areas,
    items,
    checks,
    archiveMeta: {
      [keyA]: { updatedAt: nowIso },
      [keyW]: { updatedAt: '2026-12-03T15:20:00.000Z' },
      [keyQ]: { updatedAt: '2026-12-03T16:10:00.000Z' },
      [keyO]: { updatedAt: '2026-12-03T11:30:00.000Z' },
    },
    personnel: {
      [keyA]: {
        teamLeader: 'Nguyễn Minh Quân',
        inspector: 'Lê Hoàng Phúc (QA)',
        approver: 'Phạm Đức Thành (GĐ Nhà máy)',
      },
      [keyW]: {
        teamLeader: 'Trần Thị Thu Hà',
        inspector: 'Lê Hoàng Phúc (QA)',
        approver: 'Phạm Đức Thành (GĐ Nhà máy)',
      },
      [keyQ]: {
        teamLeader: 'Lê Hoàng Phúc',
        inspector: 'Nguyễn Thị Kim Oanh (ISO)',
        approver: 'Phạm Đức Thành (GĐ Nhà máy)',
      },
      [keyO]: {
        teamLeader: 'Phạm Ngọc Lan',
        inspector: 'Nguyễn Thị Kim Oanh (ISO)',
        approver: 'Trần Mạnh Cường (GĐ Hành chính)',
      },
    },
    evidence: {
      [keyA]: {
        id: keyA,
        monthKey: DEFAULT_MONTH_KEY,
        areaId: 'area-line-a',
        beforeImage: makeInspectionSvg({
          variant: 'before',
          zoneTitle: '1. Tổng quan khu vực — Line A',
          subLabel: 'Khay bán thành phẩm & lối đi trung chuyển chưa phân định rõ',
          accent: '#0F766E',
        }),
        afterImage: makeInspectionSvg({
          variant: 'after',
          zoneTitle: '1. Tổng quan khu vực — Line A',
          subLabel: 'Tổng quan Line A gọn gàng, lối đi thông thoáng đạt chuẩn 5S',
          accent: '#0F766E',
        }),
        beforeCaption: 'Toàn cảnh khu vực kệ trung chuyển đầu ca trước khi sàng lọc & sắp xếp',
        afterCaption: 'Toàn cảnh khu vực sau 5S: phân định rõ khu vực OK/NG & nhãn vị trí',
        categories: {
          overview: {
            beforeImage: makeInspectionSvg({
              variant: 'before',
              zoneTitle: '1. Tổng quan khu vực — Line A',
              subLabel: 'Khay bán thành phẩm & lối đi trung chuyển chưa phân định rõ',
              accent: '#0F766E',
            }),
            afterImage: makeInspectionSvg({
              variant: 'after',
              zoneTitle: '1. Tổng quan khu vực — Line A',
              subLabel: 'Tổng quan Line A gọn gàng, lối đi thông thoáng đạt chuẩn 5S',
              accent: '#0F766E',
            }),
            beforeCaption: 'Toàn cảnh khu vực kệ trung chuyển đầu ca trước khi sàng lọc & sắp xếp',
            afterCaption: 'Toàn cảnh khu vực sau 5S: phân định rõ khu vực OK/NG & nhãn vị trí',
          },
          equipment: {
            beforeImage: makeInspectionSvg({
              variant: 'before',
              zoneTitle: '2. Thiết bị / Dụng cụ — Line A',
              subLabel: 'Bảng dụng cụ (Shadow board) & đồng hồ đo để lẫn trên bàn',
              accent: '#0284C7',
            }),
            afterImage: makeInspectionSvg({
              variant: 'after',
              zoneTitle: '2. Thiết bị / Dụng cụ — Line A',
              subLabel: 'Thiết bị lau sạch, dụng cụ treo đúng ô định vị trên shadow board',
              accent: '#0284C7',
            }),
            beforeCaption: 'Dụng cụ thao tác & tủ điều khiển trước khi vệ sinh và sắp xếp',
            afterCaption: 'Thiết bị và bảng dụng cụ sạch sẽ, trả về đúng vị trí quy định',
          },
          infrastructure: {
            beforeImage: makeInspectionSvg({
              variant: 'before',
              zoneTitle: '3. Cơ sở hạ tầng — Line A',
              subLabel: 'Sàn nhà, vạch sơn & cửa kính khu vực lắp ráp còn bụi bẩn',
              accent: '#0D9488',
            }),
            afterImage: makeInspectionSvg({
              variant: 'after',
              zoneTitle: '3. Cơ sở hạ tầng — Line A',
              subLabel: 'Sàn sạch không dầu mỡ, bàn làm việc & cửa kính sáng rõ',
              accent: '#0D9488',
            }),
            beforeCaption: 'Mặt sàn, bàn làm việc và cửa kính trước khi tổng vệ sinh',
            afterCaption: 'Sàn nhà, cửa kính và bàn làm việc sạch bóng, vạch sơn rõ nét',
          },
        },
        confirmer: 'Lê Hoàng Phúc (Ban 5S)',
        capturedAt: '2026-12-03',
        notes: 'Đạt chuẩn 5S mức A; duy trì kiểm tra cuối mỗi ca làm việc.',
      },
      [keyW]: {
        id: keyW,
        monthKey: DEFAULT_MONTH_KEY,
        areaId: 'area-warehouse',
        beforeImage: makeInspectionSvg({
          variant: 'before',
          zoneTitle: '1. Tổng quan khu vực — Kho NVL',
          subLabel: 'Pallet chờ nhập lấn vạch an toàn lối xe nâng',
          accent: '#0284C7',
        }),
        afterImage: makeInspectionSvg({
          variant: 'after',
          zoneTitle: '1. Tổng quan khu vực — Kho NVL',
          subLabel: 'Pallet xếp thẳng hàng trong ô quy định, thẻ kho cập nhật đầy đủ',
          accent: '#0284C7',
        }),
        beforeCaption: 'Tổng quan khu vực Dock nhập hàng lúc cao điểm chưa giải phóng pallet',
        afterCaption: 'Đã sắp xếp lại toàn khu vực kho gọn gàng đúng vạch định vị',
        categories: {
          overview: {
            beforeImage: makeInspectionSvg({
              variant: 'before',
              zoneTitle: '1. Tổng quan khu vực — Kho NVL',
              subLabel: 'Pallet chờ nhập lấn vạch an toàn lối xe nâng',
              accent: '#0284C7',
            }),
            afterImage: makeInspectionSvg({
              variant: 'after',
              zoneTitle: '1. Tổng quan khu vực — Kho NVL',
              subLabel: 'Pallet xếp thẳng hàng trong ô quy định, thẻ kho cập nhật đầy đủ',
              accent: '#0284C7',
            }),
            beforeCaption: 'Tổng quan khu vực Dock nhập hàng lúc cao điểm chưa giải phóng pallet',
            afterCaption: 'Đã sắp xếp lại toàn khu vực kho gọn gàng đúng vạch định vị',
          },
          equipment: {
            beforeImage: makeInspectionSvg({
              variant: 'before',
              zoneTitle: '2. Thiết bị / Dụng cụ — Kho NVL',
              subLabel: 'Xe nâng tay & máy quét mã vạch chưa về trạm sạc quy định',
              accent: '#0F766E',
            }),
            afterImage: makeInspectionSvg({
              variant: 'after',
              zoneTitle: '2. Thiết bị / Dụng cụ — Kho NVL',
              subLabel: 'Xe nâng tay đỗ đúng ô, thiết bị kiểm kho gọn gàng tại trạm',
              accent: '#0F766E',
            }),
            beforeCaption: 'Xe nâng tay & dụng cụ đóng gói trước khi sắp xếp',
            afterCaption: 'Thiết bị kho được vệ sinh và đưa về đúng vị trí sạc quy định',
          },
          infrastructure: {
            beforeImage: '',
            afterImage: '',
            beforeCaption: 'Cửa cuốn & nền kho gần khu vực xuất hàng',
            afterCaption: '',
          },
        },
        confirmer: 'Trần Thị Thu Hà',
        capturedAt: '2026-12-02',
        notes: 'Cần bổ sung thêm vạch phản quang tại cửa nhập hàng số 2.',
      },
      [keyQ]: {
        id: keyQ,
        monthKey: DEFAULT_MONTH_KEY,
        areaId: 'area-qc-lab',
        beforeImage: makeInspectionSvg({
          variant: 'before',
          zoneTitle: '1. Tổng quan khu vực — QC Lab',
          subLabel: 'Mẫu kiểm định & sổ ghi chép chưa phân loại sau ca đo',
          accent: '#0D9488',
        }),
        afterImage: makeInspectionSvg({
          variant: 'after',
          zoneTitle: '1. Tổng quan khu vực — QC Lab',
          subLabel: 'Toàn bộ phòng QC Lab sạch sẽ, phân khu mẫu lưu đạt chuẩn ISO',
          accent: '#0D9488',
        }),
        beforeCaption: 'Tổng quan phòng QC Lab giữa ca khi tiếp nhận lô mẫu mới',
        afterCaption: 'Tổng quan phòng thí nghiệm ngăn nắp, mẫu lưu đúng tủ quy định',
        categories: {
          overview: {
            beforeImage: makeInspectionSvg({
              variant: 'before',
              zoneTitle: '1. Tổng quan khu vực — QC Lab',
              subLabel: 'Mẫu kiểm định & sổ ghi chép chưa phân loại sau ca đo',
              accent: '#0D9488',
            }),
            afterImage: makeInspectionSvg({
              variant: 'after',
              zoneTitle: '1. Tổng quan khu vực — QC Lab',
              subLabel: 'Toàn bộ phòng QC Lab sạch sẽ, phân khu mẫu lưu đạt chuẩn ISO',
              accent: '#0D9488',
            }),
            beforeCaption: 'Tổng quan phòng QC Lab giữa ca khi tiếp nhận lô mẫu mới',
            afterCaption: 'Tổng quan phòng thí nghiệm ngăn nắp, mẫu lưu đúng tủ quy định',
          },
          equipment: {
            beforeImage: makeInspectionSvg({
              variant: 'before',
              zoneTitle: '2. Thiết bị / Dụng cụ — QC Lab',
              subLabel: 'Cân phân tích & micropipette còn vương mẫu thử',
              accent: '#0284C7',
            }),
            afterImage: makeInspectionSvg({
              variant: 'after',
              zoneTitle: '2. Thiết bị / Dụng cụ — QC Lab',
              subLabel: 'Thiết bị đo kiểm lau sạch, đậy nắp bảo vệ và giá đỡ gọn gàng',
              accent: '#0284C7',
            }),
            beforeCaption: 'Cân phân tích, tủ hút và dụng cụ thủy tinh trước 5S',
            afterCaption: 'Thiết bị phân tích sạch sẽ, dụng cụ treo giá đúng nhãn nhận diện',
          },
          infrastructure: {
            beforeImage: makeInspectionSvg({
              variant: 'before',
              zoneTitle: '3. Cơ sở hạ tầng — QC Lab',
              subLabel: 'Bệ thí nghiệm, cửa kính & sàn phòng lab chưa lau cuối ca',
              accent: '#0F766E',
            }),
            afterImage: makeInspectionSvg({
              variant: 'after',
              zoneTitle: '3. Cơ sở hạ tầng — QC Lab',
              subLabel: 'Bệ thí nghiệm kháng hóa chất, cửa ra vào và sàn sạch đạt chuẩn',
              accent: '#0F766E',
            }),
            beforeCaption: 'Bệ thí nghiệm, bàn làm việc và cửa kính QC Lab trước vệ sinh',
            afterCaption: 'Cơ sở hạ tầng phòng QC sạch sẽ, thông thoáng, sẵn sàng vận hành',
          },
        },
        confirmer: 'Nguyễn Thị Kim Oanh (ISO)',
        capturedAt: '2026-12-03',
        notes: 'Tuân thủ tốt quy chuẩn phòng sạch và hồ sơ hiệu chuẩn.',
      },
    },
  };
}
