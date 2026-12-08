import {
  BookOpen,
  Camera,
  ClipboardCheck,
  Database,
  FileJson,
  FileSpreadsheet,
  LayoutDashboard,
  Lightbulb,
  LogOut,
  MessageSquareWarning,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { ComponentType } from 'react';
import type { TabId } from '../types/fiveS';
import {
  canAccessFeedback,
  canAccessProposals,
  canCreateFeedback,
  canCreateProposal,
  canManageAccess,
  formatRolesLabel,
  type UserRole,
} from '../utils/rbacLogic';

interface SidebarProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  selectedMonthLabel: string;
  overallRate: number;
  areaCount: number;
  itemCount: number;
  userName: string;
  userEmail: string;
  userRoles: UserRole[];
  pendingRequestCount: number;
  openFeedbackCount: number;
  pendingProposalCount: number;
  onSignOut: () => void;
}

const NAV_ITEMS: Array<{
  id: TabId;
  label: string;
  sheetCode: string;
  icon: ComponentType<{ className?: string }>;
  adminOnly?: boolean;
  feedbackCreateRequired?: boolean;
  proposalCreateRequired?: boolean;
}> = [
  { id: 'dashboard', label: 'Bảng điều khiển', sheetCode: 'DASHBOARD', icon: LayoutDashboard },
  { id: 'bhvs', label: 'Phiếu theo dõi 5S', sheetCode: 'BHVS 002/1', icon: ClipboardCheck },
  { id: 'data', label: 'Danh mục dữ liệu', sheetCode: 'DATA', icon: Database },
  { id: 'evidence', label: 'Ảnh minh chứng 5S', sheetCode: 'MINH CHỨNG 5S', icon: Camera },
  {
    id: 'feedback',
    label: 'Phản ánh',
    sheetCode: 'PHẢN ÁNH 5S',
    icon: MessageSquareWarning,
    feedbackCreateRequired: true,
  },
  {
    id: 'proposal',
    label: 'Kiến nghị',
    sheetCode: 'KIẾN NGHỊ 5S',
    icon: Lightbulb,
    proposalCreateRequired: true,
  },
  { id: 'archive', label: 'Sao lưu & Xuất bản', sheetCode: 'LƯU TRỮ 5S', icon: FileJson },
  { id: 'sheets', label: 'Google Sheets', sheetCode: 'GOOGLE SHEETS', icon: FileSpreadsheet },
  {
    id: 'access',
    label: 'Phân quyền đăng nhập',
    sheetCode: 'PHÂN QUYỀN',
    icon: ShieldCheck,
    adminOnly: true,
  },
  { id: 'guide', label: 'Quy trình hướng dẫn', sheetCode: 'HƯỚNG DẪN', icon: BookOpen },
];

export function Sidebar({
  activeTab,
  onSelectTab,
  mobileOpen,
  onCloseMobile,
  selectedMonthLabel,
  overallRate,
  areaCount,
  itemCount,
  userName,
  userEmail,
  userRoles,
  pendingRequestCount,
  openFeedbackCount,
  pendingProposalCount,
  onSignOut,
}: SidebarProps) {
  const isAdmin = canManageAccess(userRoles);
  const canViewFeedback = canAccessFeedback(userRoles);
  const canSubmitFeedback = canCreateFeedback(userRoles);
  const canManageProposals = canAccessProposals(userRoles);
  const canSubmitProposal = canCreateProposal(userRoles);
  const rolesDisplay = formatRolesLabel(userRoles, 'short');
  const visibleItems = NAV_ITEMS.filter(
    (item) =>
      (!item.adminOnly || isAdmin) &&
      (!item.feedbackCreateRequired || canSubmitFeedback) &&
      (!item.proposalCreateRequired || canSubmitProposal),
  );

  const handleNav = (id: TabId) => {
    onSelectTab(id);
    onCloseMobile();
  };

  const navContent = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200">
      <div className="flex items-center justify-between px-5 h-16 border-b border-slate-200 shrink-0">
        <div className="min-w-0">
          <span className="block font-bold text-base tracking-tight text-slate-900 whitespace-nowrap truncate">
            5S_OAD
          </span>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Đóng thanh điều hướng"
          className="lg:hidden p-2 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav aria-label="Các trang tính hệ thống 5S" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left transition-colors duration-150 ${
                isActive
                  ? 'bg-teal-50 text-teal-900 font-semibold'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 font-medium'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${isActive ? 'text-teal-700' : 'text-slate-400'}`}
              />
              <span className="flex-1 min-w-0">
                <span className="flex items-center justify-between gap-2">
                  <span className="block text-sm leading-tight truncate">{item.label}</span>
                  {item.id === 'access' && pendingRequestCount > 0 && (
                    <span className="font-mono text-[11px] font-bold text-amber-700 tabular-nums shrink-0">
                      {pendingRequestCount}
                    </span>
                  )}
                  {item.id === 'feedback' && canViewFeedback && openFeedbackCount > 0 && (
                    <span className="font-mono text-[11px] font-bold text-rose-700 tabular-nums shrink-0">
                      {openFeedbackCount}
                    </span>
                  )}
                  {item.id === 'proposal' && canManageProposals && pendingProposalCount > 0 && (
                    <span className="font-mono text-[11px] font-bold text-sky-700 tabular-nums shrink-0">
                      {pendingProposalCount}
                    </span>
                  )}
                </span>
                <span
                  className={`block text-[10px] font-semibold tracking-wider mt-0.5 truncate ${
                    isActive ? 'text-teal-700' : 'text-slate-400'
                  }`}
                >
                  {item.sheetCode}
                </span>
              </span>
            </button>
          );
        })}
      </nav>

      <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 shrink-0">
        <div className="flex items-baseline justify-between">
          <span className="text-xs font-medium text-slate-500">{selectedMonthLabel}</span>
          <span className="font-mono text-sm font-semibold text-teal-800 tabular-nums">
            {overallRate.toFixed(1)}%
          </span>
        </div>
        <div className="mt-2 h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
          <div
            className="h-full bg-teal-700 transition-all duration-200"
            style={{ width: `${Math.min(100, Math.max(0, overallRate))}%` }}
          />
        </div>
        <p className="mt-2 text-xs text-slate-500 tabular-nums">
          {areaCount} khu vực · {itemCount} hạng mục
        </p>
      </div>

      {/* Signed-in account footer */}
      <div className="px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-slate-200 bg-white shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 truncate">
              {userName || 'Người dùng'}
            </p>
            <p className="text-[11px] text-slate-500 truncate" title={`${rolesDisplay}${userEmail ? ` · ${userEmail}` : ''}`}>
              {rolesDisplay}
              {userEmail ? ` · ${userEmail}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            title="Đăng xuất"
            aria-label="Đăng xuất khỏi hệ thống"
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop fixed sidebar */}
      <aside className="no-print hidden lg:block w-64 shrink-0 h-screen sticky top-0">
        {navContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex h-dvh">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full shadow-xl">{navContent}</aside>
        </div>
      )}
    </>
  );
}
