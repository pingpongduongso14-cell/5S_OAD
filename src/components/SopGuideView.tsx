import {
  ArrowDown,
  ArrowUpRight,
  CheckSquare,
  Diamond,
  Info,
  Play,
  ShieldCheck,
  Square,
} from 'lucide-react';
import type { TabId } from '../types/fiveS';

interface SopGuideViewProps {
  onNavigate: (tab: TabId) => void;
}

const SHEET_ROLES: Array<{ tab: TabId; code: string; desc: string }> = [
  {
    tab: 'bhvs',
    code: 'BHVS 002/1',
    desc: 'Phiếu theo dõi 5S chính: chọn khu vực (C6), chấm tick (D9:AD46) và xem tỷ lệ.',
  },
  {
    tab: 'dashboard',
    code: 'DASHBOARD',
    desc: 'Giao diện trực quan: tổng hợp tuân thủ và biểu đồ thống kê trạng thái thực hiện 5S.',
  },
  {
    tab: 'data',
    code: 'DATA',
    desc: 'Dữ liệu gốc: danh mục hạng mục, định kỳ và người thực hiện.',
  },
  {
    tab: 'evidence',
    code: 'MINH CHỨNG 5S',
    desc: 'Kho ảnh minh chứng Trước / Sau 5S theo từng khu vực.',
  },
  {
    tab: 'archive',
    code: 'LƯU TRỮ 5S',
    desc: 'Cơ sở dữ liệu lưu trạng thái checkbox (JSON) theo khu vực.',
  },
];

const OPERATIONAL_NOTES = [
  {
    num: '01',
    title: 'Bảo vệ trang tính & công thức tự động',
    detail:
      'Trang BHVS 002/1 đã được bảo vệ; chỉ chỉnh sửa tại C6 (Khu vực), G2:L4 (Nhân sự) và D9:AD46 (Checkbox). Không sửa cột AE:AF hay vùng tổng hợp M2:AC4.',
  },
  {
    num: '02',
    title: 'Không tự ý sửa trang LƯU TRỮ 5S',
    detail:
      'Trang LƯU TRỮ 5S lưu chuỗi JSON đồng bộ tự động vùng chấm điểm D9:AD46. Chỉnh sửa thủ công có thể làm lỗi hiển thị checkbox.',
  },
  {
    num: '03',
    title: 'Chuẩn hóa danh mục tại DATA',
    detail:
      'Khi thêm thiết bị/khu vực mới tại DATA, cần giữ nguyên cấu trúc cột Định kỳ, Thiết bị và Người thực hiện.',
  },
  {
    num: '04',
    title: 'Quy ước đánh dấu & minh chứng',
    detail:
      'Chỉ đánh dấu ☑ khi hoàn tất (Hàng ngày; Hàng tuần vào T6; Hàng tháng vào ngày cuối tháng); ô "—" là ngày không áp dụng. Luôn đính kèm ảnh Trước/Sau 5S rõ nét.',
  },
];

export function SopGuideView({ onNavigate }: SopGuideViewProps) {
  return (
    <div className="space-y-8">
      <div className="pb-6 border-b border-slate-200">
        <p className="text-xs font-semibold text-teal-800">
          Hướng dẫn sử dụng nhanh · Quy trình thao tác chuẩn (SOP)
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Hướng dẫn sử dụng nhanh Hệ thống Theo dõi Vệ sinh 5S
        </h1>
        <p className="mt-1 text-sm text-slate-600 max-w-3xl">
          Quy trình thao tác chuẩn từ chọn khu vực, chấm điểm định kỳ đến lưu trữ ảnh minh chứng và đối chiếu đồng bộ dữ liệu. Nhấn vào từng bước để đi thẳng đến màn hình thao tác.
        </p>
      </div>

      {/* 2-Column Layout: Flowchart (Left 7 cols) + Legend, Roles & Notes (Right 5 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
        {/* Interactive Flowchart */}
        <section
          aria-labelledby="sop-flowchart-heading"
          className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-6"
        >
          <h2 id="sop-flowchart-heading" className="text-base font-bold text-slate-900 mb-6">
            Sơ đồ quy trình vận hành chuẩn
          </h2>

          <div className="flex flex-col items-center space-y-3">
            {/* START */}
            <div className="w-full max-w-xl rounded-lg bg-slate-900 text-white px-5 py-3.5 text-center">
              <div className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-teal-300">
                <Play className="w-3.5 h-3.5 fill-current" />
                BẮT ĐẦU
              </div>
              <p className="text-sm mt-1">
                Mở hệ thống PHIẾU THEO DÕI 5S &amp; kiểm tra Tháng/Năm tại{' '}
                <span className="font-mono text-teal-200">BHVS 002/1!C4</span>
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
                <ArrowUpRight className="w-4 h-4 text-teal-700 group-hover:translate-x-0.5 transition-transform" />
              </div>
              <p className="text-xs text-slate-700 mt-1.5 leading-relaxed">
                Chọn Khu vực cần theo dõi tại ô C6. Hệ thống tự động tải danh mục hạng mục &amp; dữ liệu đã lưu từ{' '}
                <strong>LƯU TRỮ 5S</strong>.
              </p>
            </button>

            <div className="text-xs font-medium text-slate-500 py-1">
              ▼ Chọn phương thức chấm 5S ▼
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
                  <ArrowUpRight className="w-3.5 h-3.5 text-teal-700" />
                </div>
                <div className="text-sm font-bold text-slate-900 mt-1">
                  2A. Chấm trực tiếp trên BHVS 002/1
                </div>
                <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                  Đánh dấu ☑ vào vùng <span className="font-mono">D9:AD46</span> theo định kỳ (Hàng ngày; Hàng tuần vào T6; Hàng tháng vào ngày cuối tháng). Tỷ lệ tuân thủ &amp; trạng thái tự động tính ở cột <span className="font-mono">AE:AF</span>.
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
                  <ArrowUpRight className="w-3.5 h-3.5 text-teal-700" />
                </div>
                <div className="text-sm font-bold text-slate-900 mt-1">
                  2B. Chấm qua bảng điều khiển DASHBOARD
                </div>
                <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                  Mở trang <strong>DASHBOARD</strong>, lọc theo định kỳ và đánh dấu hoàn thành. Dùng nút chức năng để thêm khu vực, thêm hạng mục hoặc tìm nhanh.
                </p>
              </button>
            </div>

            <ArrowDown className="w-4 h-4 text-slate-400" />

            {/* DECISION DIAMOND */}
            <div className="w-full max-w-xl rounded-lg bg-amber-50/80 border border-amber-300 px-5 py-4">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                <Diamond className="w-4 h-4 fill-amber-200 text-amber-700 shrink-0" />
                CẦN THÊM / SỬA HẠNG MỤC HOẶC NGƯỜI THỰC HIỆN?
              </div>
              <p className="text-xs text-amber-900/80 mt-1">
                Kiểm tra danh sách vị trí/thiết bị &amp; nhân sự phụ trách trước khi chốt minh chứng.
              </p>

              <div className="mt-3 pt-3 border-t border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => onNavigate('data')}
                  className="inline-flex items-center gap-1 font-semibold text-amber-900 underline underline-offset-2 hover:text-amber-700"
                >
                  CÓ → Cập nhật danh mục tại DATA
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
                <span className="text-slate-600">KHÔNG → Tiếp tục bước 3</span>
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
                <span className="text-xs font-mono font-bold text-teal-800">
                  3. ĐÍNH KÈM ẢNH MINH CHỨNG 5S
                </span>
                <ArrowUpRight className="w-4 h-4 text-teal-700" />
              </div>
              <p className="text-xs text-slate-700 mt-1.5 leading-relaxed">
                Tải ảnh Trước 5S &amp; Sau 5S vào trang <strong>MINH CHỨNG 5S</strong> theo Khu vực để tự động hiển thị tại <span className="font-mono">BHVS 002/1!B48:AF54</span> kèm Người xác nhận.
              </p>
            </button>

            <ArrowDown className="w-4 h-4 text-slate-400" />

            {/* STEP 4 */}
            <button
              type="button"
              onClick={() => onNavigate('archive')}
              className="w-full max-w-xl text-left rounded-lg bg-teal-50/70 border border-teal-200 hover:border-teal-400 px-5 py-4 transition-colors group"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-mono font-bold text-teal-800">
                  4. ĐỐI CHIẾU KẾT QUẢ &amp; ĐỒNG BỘ
                </span>
                <ArrowUpRight className="w-4 h-4 text-teal-700" />
              </div>
              <p className="text-xs text-slate-700 mt-1.5 leading-relaxed">
                Kiểm tra Tỷ lệ tuân thủ tại <span className="font-mono">BHVS 002/1!V2:Y4</span> (hoặc DASHBOARD) và đảm bảo trạng thái được lưu tại <strong>LƯU TRỮ 5S</strong>.
              </p>
            </button>

            <ArrowDown className="w-4 h-4 text-slate-400" />

            {/* END */}
            <div className="w-full max-w-xl rounded-lg bg-slate-900 text-white px-5 py-3.5 text-center">
              <div className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-emerald-300">
                <Square className="w-3 h-3 fill-current" />
                KẾT THÚC QUY TRÌNH
              </div>
              <p className="text-sm mt-1">Hoàn tất chu kỳ theo dõi 5S và sẵn sàng báo cáo.</p>
            </div>
          </div>
        </section>

        {/* Right Column: Legend, Sheet Roles & Operational Rules */}
        <div className="xl:col-span-5 space-y-6">
          {/* Sheet Roles Summary */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70">
              <h2 className="text-sm font-bold text-slate-900">Tóm tắt vai trò các trang tính</h2>
            </div>
            <div className="divide-y divide-slate-100">
              {SHEET_ROLES.map((row) => (
                <button
                  key={row.code}
                  type="button"
                  onClick={() => onNavigate(row.tab)}
                  className="w-full text-left px-5 py-3.5 hover:bg-slate-50 transition-colors flex items-start justify-between gap-3"
                >
                  <div>
                    <div className="font-mono text-xs font-bold text-teal-800">{row.code}</div>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{row.desc}</p>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                </button>
              ))}
            </div>
          </section>

          {/* Quick Tip */}
          <div className="bg-teal-50/60 border border-teal-200 rounded-xl p-4 flex items-start gap-3">
            <Info className="w-4 h-4 text-teal-800 shrink-0 mt-0.5" />
            <p className="text-xs text-teal-950 leading-relaxed">
              <strong>Mẹo nhanh:</strong> Luôn chọn đúng Khu vực tại{' '}
              <span className="font-mono">BHVS 002/1!C6</span> trước khi chấm để tránh nhầm lẫn dữ liệu giữa các khu vực.
            </p>
          </div>

          {/* 4 Operational Notes */}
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
                <dt className="font-mono font-semibold text-slate-900 w-20 shrink-0">▶ / ■</dt>
                <dd>Điểm Bắt đầu / Kết thúc quy trình</dd>
              </div>
              <div className="flex items-center gap-3">
                <dt className="font-mono font-semibold text-teal-800 w-20 shrink-0">▭ Khối xanh</dt>
                <dd>Bước thao tác chính hoặc biểu mẫu nhập liệu</dd>
              </div>
              <div className="flex items-center gap-3">
                <dt className="font-mono font-semibold text-amber-800 w-20 shrink-0">◆ Khối vàng</dt>
                <dd>Điểm kiểm tra điều kiện rẽ nhánh</dd>
              </div>
              <div className="flex items-center gap-3">
                <dt className="inline-flex items-center gap-1 font-mono font-semibold text-teal-800 w-20 shrink-0">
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
