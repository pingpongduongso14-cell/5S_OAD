import { useMemo, useRef, useState } from 'react';
import {
  Check,
  Cloud,
  CloudUpload,
  Copy,
  Download,
  ExternalLink,
  History,
  Link2,
  Lock,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import type { FiveSState } from '../types/fiveS';
import {
  APP_PACKAGE_NAME,
  buildShortcutHtmlContent,
  resolvePackagedShareUrl,
  type CloudBackupSnapshot,
} from '../utils/cloudSyncLogic';
import {
  computeAreaCompliance,
  createStorageKey,
  formatMonthLabel,
  parseMonthKey,
  serializeAreaChecksJson,
} from '../utils/fiveSLogic';

interface ArchiveViewProps {
  state: FiveSState;
  monthKey: string;
  selectedAreaId: string;
  canEdit: boolean;
  isAdmin: boolean;
  cloudSyncBusy: boolean;
  lastCloudSyncAt: string | null;
  cloudBackups: CloudBackupSnapshot[];
  backupsLoading: boolean;
  onChangeMonth: (monthKey: string) => void;
  onSelectArea: (areaId: string) => void;
  onImportState: (nextState: FiveSState) => void;
  onResetDemo: () => void;
  onSyncNowToCloud: () => Promise<void>;
  onCreateCloudBackup: (label: string) => Promise<void>;
  onRestoreCloudBackup: (backup: CloudBackupSnapshot) => Promise<void>;
  onDeleteCloudBackup: (backupId: string) => Promise<void>;
  onRefreshCloudBackups: () => Promise<void>;
}

export function ArchiveView({
  state,
  monthKey,
  selectedAreaId,
  canEdit,
  isAdmin,
  cloudSyncBusy,
  lastCloudSyncAt,
  cloudBackups,
  backupsLoading,
  onChangeMonth,
  onSelectArea,
  onImportState,
  onResetDemo,
  onSyncNowToCloud,
  onCreateCloudBackup,
  onRestoreCloudBackup,
  onDeleteCloudBackup,
  onRefreshCloudBackups,
}: ArchiveViewProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedNamedLink, setCopiedNamedLink] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [backupLabel, setBackupLabel] = useState('');
  const [backupBusy, setBackupBusy] = useState(false);
  const [confirmRestoreId, setConfirmRestoreId] = useState<string | null>(null);
  const [confirmDeleteBackupId, setConfirmDeleteBackupId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const shareableUrl = useMemo(
    () =>
      resolvePackagedShareUrl(
        typeof window !== 'undefined' ? window.location.origin : undefined,
        APP_PACKAGE_NAME,
        typeof window !== 'undefined' ? window.location.pathname : undefined,
      ),
    [],
  );

  const { year, month } = parseMonthKey(monthKey);

  const activeArea =
    state.areas.find((a) => a.id === selectedAreaId) ?? state.areas[0] ?? null;

  const activeJson = useMemo(() => {
    if (!activeArea) return '{}';
    const key = createStorageKey(monthKey, activeArea.id);
    return serializeAreaChecksJson(activeArea.id, monthKey, state.checks[key]);
  }, [activeArea, monthKey, state.checks]);

  const handleCopyJson = async () => {
    if (!activeArea) return;
    try {
      await navigator.clipboard.writeText(activeJson);
      setCopiedKey(activeArea.id);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(shareableUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      setFeedback({
        type: 'ok',
        text: `Liên kết sử dụng: ${shareableUrl}`,
      });
    }
  };

  const handleCopyNamedLink = async () => {
    const plainText = `${APP_PACKAGE_NAME}: ${shareableUrl}`;
    const htmlContent = `<a href="${shareableUrl}">${APP_PACKAGE_NAME}</a>`;
    try {
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/html': new Blob([htmlContent], { type: 'text/html' }),
            'text/plain': new Blob([plainText], { type: 'text/plain' }),
          }),
        ]);
      } else {
        await navigator.clipboard.writeText(plainText);
      }
      setCopiedNamedLink(true);
      setTimeout(() => setCopiedNamedLink(false), 2400);
    } catch {
      setFeedback({
        type: 'ok',
        text: plainText,
      });
    }
  };

  const handleCopyInviteMessage = async () => {
    const inviteText = `${APP_PACKAGE_NAME} — Hệ thống Theo dõi Vệ sinh 5S (BHVS 002/1)\nLiên kết dùng chung: ${shareableUrl}\nHướng dẫn: Mở liên kết ${APP_PACKAGE_NAME} và đăng nhập bằng tài khoản Google đã được cấp quyền để theo dõi 5S, chấm phiếu BHVS 002/1 và tải ảnh minh chứng.`;
    try {
      await navigator.clipboard.writeText(inviteText);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2400);
    } catch {
      setFeedback({
        type: 'ok',
        text: inviteText,
      });
    }
  };

  const handleDownloadShortcutHtml = () => {
    const html = buildShortcutHtmlContent(shareableUrl, APP_PACKAGE_NAME);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${APP_PACKAGE_NAME}.html`;
    a.click();
    URL.revokeObjectURL(url);
    setFeedback({
      type: 'ok',
      text: `Đã tải tệp phím tắt ${APP_PACKAGE_NAME}.html — gửi tệp này hoặc đường dẫn để nhân sự mở nhanh ứng dụng dùng chung.`,
    });
  };

  const handleSyncCloudClick = async () => {
    setFeedback(null);
    try {
      await onSyncNowToCloud();
      setFeedback({
        type: 'ok',
        text: `Đã cập nhật toàn bộ dữ liệu (${state.areas.length} khu vực, ${state.items.length} hạng mục) lên đám mây thành công.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Không thể đồng bộ dữ liệu lên đám mây. Vui lòng thử lại.',
      });
    }
  };

  const handleCreateBackupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || backupBusy) return;
    setBackupBusy(true);
    setFeedback(null);
    try {
      const effectiveLabel =
        backupLabel.trim() ||
        `${APP_PACKAGE_NAME} — Sao lưu ${formatMonthLabel(monthKey)} (${new Date().toLocaleString('vi-VN')})`;
      await onCreateCloudBackup(effectiveLabel);
      setBackupLabel('');
      setFeedback({
        type: 'ok',
        text: `Đã đồng bộ dữ liệu dùng chung và tạo bản sao lưu đám mây "${effectiveLabel}" thành công.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Không thể tạo bản sao lưu đám mây. Vui lòng thử lại.',
      });
    } finally {
      setBackupBusy(false);
    }
  };

  const handleConfirmRestore = async (backup: CloudBackupSnapshot) => {
    if (!canEdit || backupBusy) return;
    setBackupBusy(true);
    setFeedback(null);
    try {
      await onRestoreCloudBackup(backup);
      setConfirmRestoreId(null);
      setFeedback({
        type: 'ok',
        text: `Đã khôi phục bản sao lưu "${backup.label}" (${backup.areaCount} khu vực, ${backup.itemCount} hạng mục) và cập nhật đồng bộ.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Không thể khôi phục bản sao lưu. Vui lòng thử lại.',
      });
    } finally {
      setBackupBusy(false);
    }
  };

  const handleConfirmDeleteBackup = async (backup: CloudBackupSnapshot) => {
    if (!isAdmin || backupBusy) return;
    setBackupBusy(true);
    setFeedback(null);
    try {
      await onDeleteCloudBackup(backup.id);
      setConfirmDeleteBackupId(null);
      setFeedback({
        type: 'ok',
        text: `Đã xóa bản sao lưu "${backup.label}".`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Không thể xóa bản sao lưu. Vui lòng thử lại.',
      });
    } finally {
      setBackupBusy(false);
    }
  };

  const handleExportAll = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${APP_PACKAGE_NAME}_Backup_${monthKey}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Partial<FiveSState>;
        if (!Array.isArray(parsed.areas) || !Array.isArray(parsed.items) || !parsed.checks) {
          setFeedback({
            type: 'err',
            text: 'Tệp JSON không đúng cấu trúc sao lưu của hệ thống LƯU TRỮ 5S.',
          });
          return;
        }
        onImportState({
          areas: parsed.areas,
          items: parsed.items,
          checks: parsed.checks,
          archiveMeta: parsed.archiveMeta ?? {},
          personnel: parsed.personnel ?? {},
          evidence: parsed.evidence ?? {},
        });
        setFeedback({
          type: 'ok',
          text: `Đã khôi phục thành công ${parsed.areas.length} khu vực và ${parsed.items.length} hạng mục từ tệp JSON.`,
        });
      } catch {
        setFeedback({
          type: 'err',
          text: 'Không thể đọc tệp JSON. Vui lòng kiểm tra lại định dạng.',
        });
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-slate-500">
            <span className="font-semibold text-teal-800">LƯU TRỮ 5S</span> · Đồng bộ đám mây, sao lưu dữ liệu &amp; xuất bản liên kết sử dụng
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Sao lưu dữ liệu &amp; Liên kết xuất bản
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            aria-label="Chọn tháng lưu trữ"
            type="month"
            value={monthKey}
            onChange={(e) => e.target.value && onChangeMonth(e.target.value)}
            className="px-3 py-1.5 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
          <button
            type="button"
            onClick={handleExportAll}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Xuất bản sao JSON
          </button>
          {canEdit && (
            <>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                Nhập JSON
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                aria-label="Nhập tệp JSON sao lưu 5S"
                onChange={(e) => handleImportFile(e.target.files?.[0])}
                className="hidden"
              />
            </>
          )}
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`px-4 py-3 rounded-lg border text-xs font-medium ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Published Link + Cloud Sync & Backup Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Published Share Link Card */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-teal-800">
                <Link2 className="w-4 h-4" />
                Gói liên kết dùng chung · <span className="font-mono">{APP_PACKAGE_NAME}</span>
              </div>
              <h2 className="mt-1 text-base font-bold text-slate-900">
                Chia sẻ ứng dụng {APP_PACKAGE_NAME}
              </h2>
            </div>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">
            Gửi liên kết <strong className="font-mono text-slate-900">{APP_PACKAGE_NAME}</strong> bên dưới
            cho các thành viên đã được cấp quyền trong mục <strong>Phân quyền đăng nhập</strong>. Mọi
            dữ liệu khu vực, hạng mục và chấm điểm 5S đều được đồng bộ trực tiếp qua hệ thống cơ sở dữ
            liệu đám mây.
          </p>

          <div className="space-y-2.5">
            <label
              htmlFor="published-app-url"
              className="block text-xs font-semibold text-slate-700"
            >
              Đường dẫn ứng dụng {APP_PACKAGE_NAME}
            </label>
            <div className="flex items-center gap-2">
              <input
                id="published-app-url"
                type="text"
                readOnly
                value={shareableUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="flex-1 min-w-0 px-3 py-2 font-mono text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
              <button
                type="button"
                onClick={handleCopyShareLink}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap shrink-0"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    Đã sao chép
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Sao chép link
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <button
                type="button"
                onClick={handleCopyNamedLink}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-teal-800 whitespace-nowrap"
              >
                {copiedNamedLink ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                    Đã chép link {APP_PACKAGE_NAME}
                  </>
                ) : (
                  <>
                    <Link2 className="w-3.5 h-3.5 text-slate-500" />
                    Chép link tên {APP_PACKAGE_NAME}
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleCopyInviteMessage}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-teal-800 whitespace-nowrap"
              >
                {copiedInvite ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                    Đã chép lời mời
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-slate-500" />
                    Chép lời mời
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleDownloadShortcutHtml}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-teal-800 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-slate-500" />
                Tải {APP_PACKAGE_NAME}.html
              </button>
            </div>
            <a
              href={shareableUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-800 hover:text-teal-900 whitespace-nowrap"
            >
              Mở {APP_PACKAGE_NAME}
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </section>

        {/* Cloud Sync & Backup Snapshots Card */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-teal-800">
                <Cloud className="w-4 h-4" />
                Đồng bộ &amp; Sao lưu Đám mây (Firestore)
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {lastCloudSyncAt
                  ? `Cập nhật đám mây gần nhất: ${new Date(lastCloudSyncAt).toLocaleString('vi-VN')}`
                  : 'Dữ liệu tự động đồng bộ khi chỉnh sửa; có thể cập nhật thủ công bất cứ lúc nào.'}
              </p>
            </div>

            <div className="flex items-center gap-2">
              {canEdit && (
                <button
                  type="button"
                  onClick={handleSyncCloudClick}
                  disabled={cloudSyncBusy}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 whitespace-nowrap"
                >
                  <CloudUpload className="w-3.5 h-3.5" />
                  {cloudSyncBusy ? 'Đang cập nhật...' : 'Cập nhật lên Đám mây'}
                </button>
              )}
              <button
                type="button"
                onClick={() => void onRefreshCloudBackups()}
                disabled={backupsLoading}
                aria-label="Làm mới danh sách bản sao lưu"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${backupsLoading ? 'animate-spin' : ''}`} />
                Làm mới
              </button>
            </div>
          </div>

          <div className="p-5 space-y-4">
            {!canEdit && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 flex items-center gap-2 text-xs text-slate-600">
                <Lock className="w-3.5 h-3.5 shrink-0 text-slate-500" />
                <span>
                  Chức năng cập nhật đám mây, sao lưu, nhập JSON và khôi phục dữ liệu chỉ dành cho{' '}
                  <strong>Quản trị viên</strong>. Bạn có thể xem lịch sử, sao chép link và tải bản
                  sao JSON cục bộ.
                </span>
              </div>
            )}

            {canEdit && (
              <form
                onSubmit={handleCreateBackupSubmit}
                className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
              >
                <input
                  id="cloud-backup-label"
                  type="text"
                  maxLength={120}
                  value={backupLabel}
                  onChange={(e) => setBackupLabel(e.target.value)}
                  placeholder={`Tên bản sao lưu (mặc định: ${APP_PACKAGE_NAME} — Sao lưu ${formatMonthLabel(monthKey)})`}
                  aria-label="Tên bản sao lưu đám mây"
                  className="flex-1 px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
                <button
                  type="submit"
                  disabled={backupBusy || cloudSyncBusy}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-slate-100 border border-slate-300 rounded-lg hover:bg-slate-200 disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <History className="w-3.5 h-3.5" />
                  {backupBusy ? 'Đang sao lưu...' : 'Đồng bộ & Tạo bản sao lưu'}
                </button>
              </form>
            )}

            {/* Saved Cloud Backups List */}
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-[11px] font-semibold text-slate-600">
                <span>Lịch sử bản sao lưu Đám mây ({cloudBackups.length})</span>
                <span>Bản chụp cố định (chỉ đọc)</span>
              </div>

              {backupsLoading && cloudBackups.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-500">
                  Đang tải danh sách bản sao lưu đám mây...
                </div>
              ) : cloudBackups.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-500">
                  Chưa có bản sao lưu đám mây nào. Nhấn <strong>Tạo bản sao lưu Đám mây</strong> để
                  lưu mốc dữ liệu hiện tại.
                </div>
              ) : (
                <ul className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
                  {cloudBackups.map((backup) => (
                    <li
                      key={backup.id}
                      className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs hover:bg-slate-50/70"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-slate-900 truncate">{backup.label}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-mono tabular-nums">
                            {backup.areaCount} KV · {backup.itemCount} hạng mục
                          </span>
                          <span>·</span>
                          <span>{backup.createdByName}</span>
                          {backup.createdAt && (
                            <>
                              <span>·</span>
                              <span className="font-mono tabular-nums">
                                {new Date(backup.createdAt).toLocaleString('vi-VN')}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {canEdit &&
                          (confirmRestoreId === backup.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setConfirmRestoreId(null)}
                                className="px-2 py-1 text-[11px] text-slate-600 hover:text-slate-900"
                              >
                                Hủy
                              </button>
                              <button
                                type="button"
                                disabled={backupBusy}
                                onClick={() => void handleConfirmRestore(backup)}
                                className="px-2.5 py-1 text-[11px] font-semibold text-white bg-teal-700 rounded-md hover:bg-teal-800 disabled:opacity-60"
                              >
                                Xác nhận khôi phục
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteBackupId(null);
                                setConfirmRestoreId(backup.id);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-md hover:bg-teal-100"
                            >
                              <RotateCcw className="w-3 h-3" />
                              Khôi phục
                            </button>
                          ))}

                        {isAdmin &&
                          (confirmDeleteBackupId === backup.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteBackupId(null)}
                                className="px-2 py-1 text-[11px] text-slate-600 hover:text-slate-900"
                              >
                                Hủy
                              </button>
                              <button
                                type="button"
                                disabled={backupBusy}
                                onClick={() => void handleConfirmDeleteBackup(backup)}
                                className="px-2.5 py-1 text-[11px] font-semibold text-white bg-red-600 rounded-md hover:bg-red-700 disabled:opacity-60"
                              >
                                Xóa
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              aria-label={`Xóa bản sao lưu ${backup.label}`}
                              onClick={() => {
                                setConfirmRestoreId(null);
                                setConfirmDeleteBackupId(backup.id);
                              }}
                              className="p-1.5 text-slate-400 hover:text-red-600 rounded-md hover:bg-red-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          ))}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Protection Notice (Rule 2 from CSV) */}
      <div className="bg-slate-100/80 border border-slate-200 rounded-xl px-5 py-3.5 flex items-start gap-3 text-xs text-slate-700">
        <Lock className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold text-slate-900">Trang tính được bảo vệ khỏi chỉnh sửa thủ công: </span>
          Chuỗi JSON dưới đây tự động đồng bộ mỗi khi bạn đánh dấu tại <strong>BHVS 002/1</strong>.
          Không chỉnh sửa thủ công cấu trúc JSON để tránh sai lệch trạng thái checkbox.
        </div>
      </div>

      {/* Records Table + Read-Only JSON Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70">
            <h2 className="text-sm font-bold text-slate-900">
              Bản ghi đồng bộ — {formatMonthLabel(monthKey)}
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/60 text-slate-600 font-semibold">
                  <th className="py-3 px-4">Khu vực</th>
                  <th className="py-3 px-3 text-right">Đã chấm</th>
                  <th className="py-3 px-3 text-right">Tỷ lệ</th>
                  <th className="py-3 px-4 text-right">Cập nhật</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {state.areas.map((area) => {
                  const key = createStorageKey(monthKey, area.id);
                  const areaItems = state.items.filter((i) => i.areaId === area.id);
                  const stats = computeAreaCompliance(areaItems, state.checks[key], year, month);
                  const updatedAt = state.archiveMeta[key]?.updatedAt;
                  const isSelected = activeArea?.id === area.id;

                  return (
                    <tr
                      key={area.id}
                      className={`transition-colors ${
                        isSelected ? 'bg-teal-50/60' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => onSelectArea(area.id)}
                          className="text-left"
                        >
                          <div className="font-semibold text-slate-900">{area.name}</div>
                          <div className="font-mono text-[11px] text-slate-400">{key}</div>
                        </button>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                        {stats.completed}/{stats.totalApplicable}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums text-slate-900">
                        {stats.rate.toFixed(1)}%
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                        {updatedAt ? new Date(updatedAt).toLocaleString('vi-VN') : 'Chưa phát sinh'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Safe Reset Demo Data Action */}
          {canEdit && (
            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/50 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-slate-500">Khôi phục bộ dữ liệu mẫu ban đầu</span>
              {confirmReset ? (
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="px-2.5 py-1 text-slate-600 hover:text-slate-900"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onResetDemo();
                      setConfirmReset(false);
                    }}
                    className="px-3 py-1 font-semibold text-white bg-red-600 rounded-md hover:bg-red-700"
                  >
                    Xác nhận khôi phục
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Khôi phục dữ liệu mẫu
                </button>
              )}
            </div>
          )}
        </section>

        {/* Read-only JSON Payload Inspector */}
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 truncate">
                Chuỗi JSON — {activeArea ? `${activeArea.code} (${activeArea.name})` : '—'}
              </h2>
            </div>
            <button
              type="button"
              onClick={handleCopyJson}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap"
            >
              {copiedKey === activeArea?.id ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                  Đã sao chép
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Sao chép JSON
                </>
              )}
            </button>
          </div>

          <pre
            data-testid="archive-json-preview"
            className="p-5 bg-slate-900 text-slate-100 font-mono text-xs leading-relaxed overflow-x-auto max-h-[460px] overflow-y-auto"
          >
            {activeJson}
          </pre>
        </section>
      </div>
    </div>
  );
}
