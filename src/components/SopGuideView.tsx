import {
  ArrowDown,
  ArrowUpRight,
  Camera,
  CheckSquare,
  Diamond,
  Info,
  Lightbulb,
  Lock,
  MessageSquareWarning,
  Play,
  ShieldCheck,
  Square,
  Users,
} from 'lucide-react';
import type { TabId } from '../types/fiveS';

interface SopGuideViewProps {
  onNavigate: (tab: TabId) => void;
  isAdmin?: boolean;
  canViewFeedback?: boolean;
  canManageProposals?: boolean;
}

interface ModuleSummary {
  tab: TabId;
  code: string;
  label: string;
  desc: string;
  adminOnly?: boolean;
}

const APP_MODULES: ModuleSummary[] = [
  {
    tab: 'dashboard',
    code: 'DASHBOARD',
    label: 'Bảng điều khiển',
    desc: 'Tổng hợp tỷ lệ tuân thủ toàn hệ thống và từng khu vực, biểu đồ phân bố trạng thái, tiến độ theo ngày và danh sách hạng mục dưới 90% cần ưu tiên.',
  },
  {
    tab: 'bhvs',
    code: 'BHVS 002/1',
    label: 'Phiếu theo dõi 5S',
    desc: 'Phiếu chấm chính: chọn khu vực (C6), chấm tick (D9:AD46), cập nhật nhân sự xác nhận (G2:L4 cho Quản trị/Giám sát), xem ảnh minh chứng (B48:AF54) và in biểu mẫu.',
  },
  {
    tab: 'data',
    code: 'DATA',
    label: 'Danh mục dữ liệu',
    desc: 'Quản lý danh mục khu vực (KV) và hạng mục kiểm tra theo định kỳ (Hàng ngày/Tuần/Tháng). Chỉ Quản trị viên được thêm, sửa hoặc xóa danh mục.',
  },
  {
    tab: 'evidence',
    code: 'MINH CHỨNG 5S',
    label: 'Ảnh minh chứng 5S',
    desc: 'Lưu ảnh Trước / Sau 5S theo 3 thể loại chuẩn cho mỗi khu vực; tự nén ảnh từ điện thoại/máy tính, tự động lưu Cloud và giữ riêng phần đánh giá Trưởng Labo cho Quản trị & Giám sát.',
  },
  {
    tab: 'feedback',
    code: 'PHẢN ÁNH 5S',
    label: 'Phản ánh',
    desc: 'Mọi tài khoản đều tạo được phản ánh 5S mới kèm ảnh, chọn khu vực/Lab/tầng và mục Gửi đến Trưởng phòng. Kết quả xử lý chỉ Quản trị viên & Giám sát được xem.',
  },
  {
    tab: 'proposal',
    code: 'KIẾN NGHỊ 5S',
    label: 'Kiến nghị',
    desc: 'Đề xuất thay đổi khu vực phụ trách, cải tiến quy trình thực hiện hoặc đề xuất giải pháp 5S và gửi toàn bộ nội dung đến email Trưởng phòng. Mọi tài khoản theo dõi kiến nghị của mình; Quản trị & Giám sát phê duyệt toàn hệ thống.',
  },
  {
    tab: 'archive',
    code: 'LƯU TRỮ 5S',
    label: 'Sao lưu & Xuất bản',
    desc: 'Theo dõi trạng thái đồng bộ Cloud theo thời gian thực, tạo/khôi phục bản sao lưu đám mây, xuất nhập JSON lưu trữ 5S và chia sẻ liên kết gói 5S_OAD.',
  },
  {
    tab: 'sheets',
    code: 'GOOGLE SHEETS',
    label: 'Google Sheets',
    desc: 'Dành cho Quản trị viên đăng nhập Google để khởi tạo tệp chuẩn và đồng bộ hai chiều 4 trang tính: BHVS 002/1, DATA, LƯU TRỮ 5S và MINH CHỨNG 5S.',
  },
  {
    tab: 'access',
    code: 'PHÂN QUYỀN',
    label: 'Phân quyền đăng nhập',
    desc: 'Dành cho Quản trị viên duyệt yêu cầu truy cập, gán nhiều vai trò kết hợp, phân công phạm vi khu vực (KV) cho nhân sự thực hiện 5S hoặc thu hồi quyền.',
    adminOnly: true,
  },
];

const RBAC_ROLES = [
  {
    role: 'Quản trị viên (Admin)',
    scope: 'Toàn hệ thống',
    summary:
      'Toàn quyền chấm 5S, quản lý DATA, sao lưu Cloud, đồng bộ Google Sheets, đánh giá Trưởng Labo, xử lý Phản ánh, phê duyệt toàn bộ Kiến nghị và cấu hình Phân quyền / Email Trưởng phòng.',
  },
  {
    role: 'Giám sát (Supervisor)',
    scope: 'Tất cả khu vực',
    summary:
      'Chấm BHVS 002/1 & cập nhật nhân sự (G2:L4), tải ảnh & đánh giá Trưởng Labo, xem và xử lý toàn bộ Phản ánh & Kiến nghị 5S trên toàn hệ thống (không sửa DATA hay Phân quyền).',
  },
  {
    role: 'Nhân sự thực hiện 5S (Auditor)',
    scope: 'Theo KV được phân công',
    summary:
      'Chấm điểm BHVS 002/1 và tải ảnh minh chứng (3 thể loại) thuộc các khu vực được giao; tạo Phản ánh mới, gửi & theo dõi Kiến nghị cá nhân đến Trưởng phòng; ẩn đánh giá Trưởng Labo và kết quả Phản ánh chung.',
  },
  {
    role: 'Chỉ xem báo cáo (Viewer)',
    scope: 'Chỉ xem & Đề xuất/Phản ánh',
    summary:
      'Xem Dashboard, phiếu BHVS 002/1, ảnh minh chứng và Lưu trữ 5S; có quyền tạo Phản ánh mới và gửi/theo dõi Kiến nghị cá nhân đến Trưởng phòng; ẩn đánh giá Trưởng Labo và kết quả Phản ánh chung.',
  },
];

const OPERATIONAL_NOTES = [
  {
    num: '01',
    title: 'Quy ước chấm BHVS 002/1 & bảo vệ công thức',
    detail:
      'Chỉ chấm tại D9:AD46 theo đúng định kỳ: Hàng ngày (trừ Chủ nhật), Hàng tuần vào Thứ 6, Hàng tháng vào ngày cuối tháng; ô "—" là ngày không áp dụng. Chỉ Quản trị & Giám sát chỉnh sửa thông tin nhân sự tại G2:L4; cột tỷ lệ AE:AF và vùng tổng hợp tự động tính.',
  },
  {
    num: '02',
    title: 'Ảnh minh chứng 3 thể loại & tự động lưu từ thiết bị di động',
    detail:
      'Mỗi khu vực cần đủ ảnh Trước/Sau 5S cho: (1) Tổng quan khu vực phụ trách, (2) Thiết bị/Dụng cụ, và (3) Cơ sở hạ tầng (sàn, cửa ra vào, kính, bàn làm việc, bệ thí nghiệm...). Ảnh tải từ điện thoại hoặc máy tính được tự động nén, lưu ngay và đồng bộ tức thời sang BHVS 002/1!B48:AF54.',
  },
  {
    num: '03',
    title: 'Bảo mật đánh giá Trưởng Labo & kết quả Phản ánh 5S',
    detail:
      'Mục "Xác nhận của Trưởng Labo & Ghi chú đánh giá" (tại MINH CHỨNG 5S và BHVS 002/1) cùng danh sách kết quả xử lý tại PHẢN ÁNH 5S chỉ hiển thị với Quản trị viên và Giám sát. Mọi tài khoản đều có quyền tạo phản ánh mới và gửi qua mục Gửi đến Trưởng phòng.',
  },
  {
    num: '04',
    title: 'Kiến nghị cải tiến & gửi toàn bộ nội dung đến Trưởng phòng',
    detail:
      'Tại KIẾN NGHỊ 5S, mọi tài khoản có thể đề xuất thay đổi khu vực phụ trách, cải tiến quy trình thực hiện hoặc đề xuất giải pháp kèm ảnh minh họa và gửi toàn bộ nội dung qua email Trưởng phòng (hỗ trợ Gmail Web và mail công ty). Quản trị viên & Giám sát xem, phản hồi và phê duyệt toàn bộ kiến nghị.',
  },
  {
    num: '05',
    title: 'Sao lưu đám mây, LƯU TRỮ 5S & Google Sheets',
    detail:
      'Dữ liệu chấm điểm, nhân sự, phản ánh, kiến nghị và ảnh minh chứng được đồng bộ tự động lên Cloud theo thời gian thực. Quản trị viên sử dụng LƯU TRỮ 5S để chốt bản sao lưu đám mây / xuất JSON và dùng GOOGLE SHEETS để đồng bộ hai chiều với bảng tính doanh nghiệp.',
  },
];

export function SopGuideView({
  onNavigate,
  isAdmin = false,
  canViewFeedback = false,
  canManageProposals = false,
}: SopGuideViewProps) {
  return (
    <div className="space-y-8">
      <div className="pb-6 border-b border-slate-200">
        <p className="text-xs font-semibold text-teal-800">
          HƯỚNG DẪN · Quy trình vận hành chuẩn (SOP) · Cấu trúc hệ thống 5S_OAD
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Quy trình hướng dẫn sử dụng Hệ thống Theo dõi Vệ sinh 5S
        </h1>
        <p className="mt-1 text-sm text-slate-600 max-w-3xl">
          Quy trình thao tác chuẩn phù hợp đầy đủ các phân hệ hiện hành của ứng dụng: từ đăng nhập phân quyền 4 vai trò, theo dõi tổng quan, chấm điểm BHVS 002/1, tải ảnh minh chứng 3 thể loại, gửi Phản ánh hiện trường và Kiến nghị cải tiến đến Trưởng phòng, đến lưu trữ Cloud và đồng bộ Google Sheets. Nhấn vào từng khối để mở màn hình tương ứng.
        </p>
      </div>

      {/* 2-Column Layout: Flowchart (Left 7 cols) + Modules, Roles & Notes (Right 5 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
        {/* Interactive Flowchart */}
        <section
          aria-labelledby="sop-flowchart-heading"
          className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-5 sm:p-6"
        >
          <h2 id="sop-flowchart-heading" className="text-base font-bold text-slate-900 mb-6">
            Sơ đồ quy trình vận hành chuẩn trên 5S_OAD
          </h2>

          <div className="flex flex-col items-center space-y-3">
            {/* START */}
            <div className="w-full max-w-xl rounded-lg bg-slate-900 text-white px-5 py-3.5 text-center">
              <div className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-teal-300">
                <Play className="w-3.5 h-3.5 fill-current" />
                BẮT ĐẦU
              </div>
              <p className="text-sm mt-1">
                Đăng nhập tài khoản được phân quyền &amp; chọn Tháng/Năm theo dõi (
                <span className="font-mono text-teal-200">BHVS 002/1!C4</span>)
              </p>
              <p className="text-xs text-slate-300 mt-1">
                Hệ thống tự động tải cấu hình khu vực, lịch sử chấm 5S &amp; ảnh minh chứng mới nhất từ Cloud.
              </p>
            </div>

            <ArrowDown className="w-4 h-4 text-slate-400" />

            {/* STEP 1 */}
            <button
              type="button"
              onClick={() => onNavigate('bhvs')}
              className="w-full max-w-xl text-left rounded-lg bg-teal-50/70 border border-teal-200 hover:border-teal-400 px-5 py-4 transition-colors group"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-mono font-bold text-teal-800">
                  1. CHỌN KHU VỰC KIỂM TRA (BHVS 002/1!C6)
                </span>
                <ArrowUpRight className="w-4 h-4 text-teal-700 group-hover:translate-x-0.5 transition-transform shrink-0" />
              </div>
              <p className="text-xs text-slate-700 mt-1.5 leading-relaxed">
                Chọn Khu vực cần theo dõi tại ô <span className="font-mono font-semibold">C6</span>. Nhân sự thực hiện 5S thao tác trong các khu vực được phân công; Quản trị viên &amp; Giám sát thao tác và ký xác nhận nhân sự (<span className="font-mono">G2:L4</span>) trên mọi khu vực.
              </p>
            </button>

            <div className="text-xs font-medium text-slate-500 py-1">
              ▼ Theo dõi trực quan &amp; Chấm điểm định kỳ ▼
            </div>

            {/* BRANCH A & B */}
            <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-4">
              <button
                type="button"
                onClick={() => onNavigate('bhvs')}
                className="text-left rounded-lg bg-white border border-teal-200 hover:border-teal-500 p-4 transition-colors group"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono font-semibold text-teal-700">
                    Nhánh A · Biểu mẫu
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                </div>
                <div className="text-sm font-bold text-slate-900 mt-1">
                  2A. Chấm trực tiếp trên BHVS 002/1
                </div>
                <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                  Đánh dấu <span className="font-mono">☑</span> vào vùng <span className="font-mono">D9:AD46</span> theo định kỳ (Ngày; Tuần T6; Tháng cuối tháng). Tỷ lệ tuân thủ tự động tính ở <span className="font-mono">AE:AF</span>; hỗ trợ in phiếu A4 ngang.
                </p>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('dashboard')}
                className="text-left rounded-lg bg-white border border-teal-200 hover:border-teal-500 p-4 transition-colors group"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono font-semibold text-teal-700">
                    Nhánh B · Trực quan
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                </div>
                <div className="text-sm font-bold text-slate-900 mt-1">
                  2B. Kiểm tra tiến độ tại DASHBOARD
                </div>
                <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                  Lọc biểu đồ theo định kỳ hoặc khu vực, xem tiến độ từng ngày và danh sách hạng mục dưới 90%, rồi nhấn <strong>Mở BHVS 002/1</strong> để chấm bổ sung kịp thời.
                </p>
              </button>
            </div>

            <ArrowDown className="w-4 h-4 text-slate-400" />

            {/* DECISION DIAMOND */}
            <div className="w-full max-w-xl rounded-lg bg-amber-50/80 border border-amber-300 px-5 py-4">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                <Diamond className="w-4 h-4 fill-amber-200 text-amber-700 shrink-0" />
                PHÁT SINH CẬP NHẬT DANH MỤC, PHẢN ÁNH HOẶC KIẾN NGHỊ CẢI TIẾN?
              </div>
              <p className="text-xs text-amber-900/80 mt-1.5 leading-relaxed">
                Điều chỉnh danh mục KV/hạng mục (Quản trị viên), gửi Phản ánh hiện trường hoặc gửi Kiến nghị thay đổi khu vực phụ trách / cải tiến quy trình / đề xuất giải pháp đến email Trưởng phòng (mọi tài khoản).
              </p>

              <div className="mt-3 pt-3 border-t border-amber-200 flex flex-wrap items-center justify-between gap-2.5 text-xs">
                <button
                  type="button"
                  onClick={() => onNavigate('data')}
                  className="inline-flex items-center gap-1 font-semibold text-amber-900 underline underline-offset-2 hover:text-amber-700 text-left"
                >
                  Cập nhật DATA
                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('feedback')}
                  className="inline-flex items-center gap-1 font-semibold text-rose-800 underline underline-offset-2 hover:text-rose-700 text-left"
                >
                  <MessageSquareWarning className="w-3.5 h-3.5 shrink-0" />
                  Gửi Phản ánh
                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('proposal')}
                  className="inline-flex items-center gap-1 font-semibold text-teal-800 underline underline-offset-2 hover:text-teal-700 text-left"
                >
                  <Lightbulb className="w-3.5 h-3.5 shrink-0" />
                  Gửi Kiến nghị cải tiến
                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                </button>
              </div>
            </div>

            <ArrowDown className="w-4 h-4 text-slate-400" />

            {/* STEP 3 */}
            <button
              type="button"
              onClick={() => onNavigate('evidence')}
              className="w-full max-w-xl text-left rounded-lg bg-teal-50/70 border border-teal-200 hover:border-teal-400 px-5 py-4 transition-colors group"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-teal-800">
                  <Camera className="w-3.5 h-3.5 shrink-0" />
                  3. ĐÍNH KÈM ẢNH MINH CHỨNG 5S (3 THỂ LOẠI)
                </span>
                <ArrowUpRight className="w-4 h-4 text-teal-700 shrink-0" />
              </div>
              <p className="text-xs text-slate-700 mt-1.5 leading-relaxed">
                Tại <strong>MINH CHỨNG 5S</strong>, tải ảnh Trước &amp; Sau 5S cho đủ 3 thể loại: <strong>(1) Tổng quan khu vực</strong>, <strong>(2) Thiết bị/Dụng cụ</strong> và <strong>(3) Cơ sở hạ tầng</strong>. Ảnh từ điện thoại hay máy tính được tự động lưu ngay và hiển thị tại <span className="font-mono">BHVS 002/1!B48:AF54</span>.
              </p>
            </button>

            <ArrowDown className="w-4 h-4 text-slate-400" />

            {/* STEP 4: SUPERVISOR / ADMIN ISOLATED REVIEW */}
            <div className="w-full max-w-xl rounded-lg bg-indigo-50/70 border border-indigo-200 px-5 py-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-indigo-900">
                  <ShieldCheck className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                  4. ĐÁNH GIÁ TRƯỞNG LABO &amp; XỬ LÝ PHẢN ÁNH / KIẾN NGHỊ (QUẢN TRỊ / GIÁM SÁT)
                </span>
              </div>
              <p className="text-xs text-indigo-950/85 mt-1.5 leading-relaxed">
                Tài khoản <strong>Quản trị viên</strong> và <strong>Giám sát</strong> nhập <em>Xác nhận của Trưởng Labo &amp; Ghi chú đánh giá</em> ở cuối trang <strong>MINH CHỨNG 5S</strong>, xử lý danh sách tại <strong>PHẢN ÁNH 5S</strong> và xem xét/phê duyệt toàn bộ đề xuất tại <strong>KIẾN NGHỊ 5S</strong> (nội dung đánh giá Trưởng Labo &amp; kết quả Phản ánh chung được ẩn bảo mật với các vai trò còn lại).
              </p>
              <div className="mt-2.5 flex flex-wrap gap-4 text-xs">
                <button
                  type="button"
                  onClick={() => onNavigate('evidence')}
                  className="inline-flex items-center gap-1 font-semibold text-indigo-800 hover:text-indigo-950 underline underline-offset-2"
                >
                  Mở Minh chứng 5S
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
                {canViewFeedback && (
                  <button
                    type="button"
                    onClick={() => onNavigate('feedback')}
                    className="inline-flex items-center gap-1 font-semibold text-indigo-800 hover:text-indigo-950 underline underline-offset-2"
                  >
                    Xem danh sách Phản ánh
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                )}
                {canManageProposals && (
                  <button
                    type="button"
                    onClick={() => onNavigate('proposal')}
                    className="inline-flex items-center gap-1 font-semibold text-indigo-800 hover:text-indigo-950 underline underline-offset-2"
                  >
                    Duyệt Kiến nghị 5S
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <ArrowDown className="w-4 h-4 text-slate-400" />

            {/* STEP 5: ARCHIVE & SHEETS */}
            <div className="w-full max-w-xl grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => onNavigate('archive')}
                className="text-left rounded-lg bg-teal-50/70 border border-teal-200 hover:border-teal-400 px-4 py-3.5 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono font-bold text-teal-800">
                    5A. LƯU TRỮ 5S &amp; CLOUD
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                </div>
                <p className="text-xs text-slate-700 mt-1.5 leading-relaxed">
                  Kiểm tra đồng bộ Cloud thời gian thực, chốt bản sao lưu đám mây, xuất JSON hoặc tạo liên kết chia sẻ <strong>5S_OAD</strong>.
                </p>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('sheets')}
                className="text-left rounded-lg bg-teal-50/70 border border-teal-200 hover:border-teal-400 px-4 py-3.5 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono font-bold text-teal-800">
                    5B. ĐỒNG BỘ GOOGLE SHEETS
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                </div>
                <p className="text-xs text-slate-700 mt-1.5 leading-relaxed">
                  Quản trị viên kết nối tài khoản Google để đẩy hoặc tải dữ liệu hai chiều với bảng tính chuẩn <span className="font-mono">BHVS 002/1</span>.
                </p>
              </button>
            </div>

            <ArrowDown className="w-4 h-4 text-slate-400" />

            {/* END */}
            <div className="w-full max-w-xl rounded-lg bg-slate-900 text-white px-5 py-3.5 text-center">
              <div className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-emerald-300">
                <Square className="w-3 h-3 fill-current" />
                KẾT THÚC QUY TRÌNH
              </div>
              <p className="text-sm mt-1">
                Hoàn tất chu kỳ theo dõi 5S — dữ liệu đã được đồng bộ, kiểm soát quyền và sẵn sàng báo cáo.
              </p>
            </div>
          </div>
        </section>

        {/* Right Column: Modules, RBAC Summary & Operational Notes */}
        <div className="xl:col-span-5 space-y-6">
          {/* App Modules Directory */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70">
              <h2 className="text-sm font-bold text-slate-900">
                Cấu trúc các phân hệ trong ứng dụng
              </h2>
            </div>
            <div className="divide-y divide-slate-100">
              {APP_MODULES.map((row) => {
                const lockedForUser = Boolean(row.adminOnly && !isAdmin);
                if (lockedForUser) {
                  return (
                    <div
                      key={row.code}
                      className="px-5 py-3.5 bg-slate-50/40 flex items-start justify-between gap-3"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-slate-700">
                            {row.code}
                          </span>
                          <span className="text-xs font-semibold text-slate-600">
                            · {row.label}
                          </span>
                          <span className="text-[11px] font-medium text-amber-800">
                            (Chỉ Quản trị viên)
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{row.desc}</p>
                      </div>
                      <Lock className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                    </div>
                  );
                }

                return (
                  <button
                    key={row.code}
                    type="button"
                    onClick={() => onNavigate(row.tab)}
                    className="w-full text-left px-5 py-3.5 hover:bg-slate-50 transition-colors flex items-start justify-between gap-3"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs font-bold text-teal-800">
                          {row.code}
                        </span>
                        <span className="text-xs font-semibold text-slate-700">
                          · {row.label}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{row.desc}</p>
                    </div>
                    <ArrowUpRight className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  </button>
                );
              })}
            </div>
          </section>

          {/* 4 RBAC Roles Matrix */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex items-center gap-2">
              <Users className="w-4 h-4 text-teal-700" />
              <h2 className="text-sm font-bold text-slate-900">
                Phân quyền 4 vai trò trên hệ thống
              </h2>
            </div>
            <div className="divide-y divide-slate-100">
              {RBAC_ROLES.map((item) => (
                <div key={item.role} className="px-5 py-3.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-xs font-bold text-slate-900">{item.role}</h3>
                    <span className="font-mono text-[11px] font-semibold text-teal-800">
                      {item.scope}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">{item.summary}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Quick Tip */}
          <div className="bg-teal-50/60 border border-teal-200 rounded-xl p-4 flex items-start gap-3">
            <Info className="w-4 h-4 text-teal-800 shrink-0 mt-0.5" />
            <p className="text-xs text-teal-950 leading-relaxed">
              <strong>Mẹo nhanh:</strong> Khi chụp ảnh minh chứng bằng điện thoại tại{' '}
              <strong>MINH CHỨNG 5S</strong>, hệ thống tự động nén và lưu ngay sau khi chọn ảnh; còn khi tạo{' '}
              <strong>PHẢN ÁNH 5S</strong> hoặc <strong>KIẾN NGHỊ 5S</strong>, hệ thống tự động mở bản nháp toàn bộ nội dung để gửi ngay qua Gmail hoặc ứng dụng email công ty đến Trưởng phòng.
            </p>
          </div>

          {/* Operational Notes */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-slate-600" />
              <h2 className="text-sm font-bold text-slate-900">Lưu ý quan trọng khi vận hành</h2>
            </div>
            <div className="divide-y divide-slate-100">
              {OPERATIONAL_NOTES.map((note) => (
                <div key={note.num} className="px-5 py-3.5">
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono text-xs font-bold text-teal-700">{note.num}.</span>
                    <h3 className="text-xs font-bold text-slate-900">{note.title}</h3>
                  </div>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">{note.detail}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Symbol Legend */}
          <section className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="text-xs font-bold text-slate-900 mb-3">Chú giải ký hiệu sơ đồ</h2>
            <dl className="space-y-2 text-xs text-slate-600">
              <div className="flex items-center gap-3">
                <dt className="font-mono font-semibold text-slate-900 w-24 shrink-0">▶ / ■</dt>
                <dd>Điểm Bắt đầu / Kết thúc quy trình</dd>
              </div>
              <div className="flex items-center gap-3">
                <dt className="font-mono font-semibold text-teal-800 w-24 shrink-0">▭ Khối xanh</dt>
                <dd>Bước thao tác chính hoặc biểu mẫu nhập liệu</dd>
              </div>
              <div className="flex items-center gap-3">
                <dt className="font-mono font-semibold text-amber-800 w-24 shrink-0">◆ Khối vàng</dt>
                <dd>Điểm rẽ nhánh cập nhật danh mục hoặc phản ánh sự cố</dd>
              </div>
              <div className="flex items-center gap-3">
                <dt className="font-mono font-semibold text-indigo-800 w-24 shrink-0">▭ Khối tím</dt>
                <dd>Bước đánh giá &amp; xử lý bảo mật chỉ dành cho Quản trị / Giám sát</dd>
              </div>
              <div className="flex items-center gap-3">
                <dt className="inline-flex items-center gap-1 font-mono font-semibold text-teal-800 w-24 shrink-0">
                  <CheckSquare className="w-3.5 h-3.5" /> / —
                </dt>
                <dd>Hoàn tất 5S / Ngày không áp dụng theo định kỳ</dd>
              </div>
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
}
