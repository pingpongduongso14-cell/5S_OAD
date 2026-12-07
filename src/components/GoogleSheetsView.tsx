import { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  DownloadCloud,
  ExternalLink,
  FilePlus2,
  Link2,
  Lock,
  LogOut,
  RefreshCw,
  Table2,
  UploadCloud,
} from 'lucide-react';
import type { FiveSState } from '../types/fiveS';
import { formatMonthLabel } from '../utils/fiveSLogic';
import { clearAccessToken, getAccessToken } from '../utils/googleAuth';
import {
  SheetsApiError,
  type SpreadsheetMetadata,
  createFiveSSpreadsheet,
  fetchSheetValues,
  fetchSpreadsheetMetadata,
  pullFiveSStateFromSpreadsheet,
  syncFiveSStateToSpreadsheet,
} from '../utils/googleSheetsApi';
import { SHEET_TABS, extractSpreadsheetId } from '../utils/sheetsMapper';
import { GoogleSignInButton } from './GoogleSignInButton';
import {
  SheetsConfirmDialog,
  type SheetsConfirmationRequest,
} from './SheetsConfirmDialog';

const SAVED_SHEET_ID_KEY = 'bhvs_002_1_linked_spreadsheet_id_v1';

interface GoogleSheetsViewProps {
  state: FiveSState;
  monthKey: string;
  selectedAreaId: string;
  canManageCatalog: boolean;
  user: User | null;
  needsAuth: boolean;
  isLoggingIn: boolean;
  authError: string;
  onLogin: () => Promise<void>;
  onLogout: () => Promise<void>;
  onAuthExpired: () => void;
  onImportState: (nextState: FiveSState) => void;
}

export function GoogleSheetsView({
  state,
  monthKey,
  selectedAreaId,
  canManageCatalog,
  user,
  needsAuth,
  isLoggingIn,
  authError,
  onLogin,
  onLogout,
  onAuthExpired,
  onImportState,
}: GoogleSheetsViewProps) {
  const [sheetUrlInput, setSheetUrlInput] = useState<string>(() => {
    try {
      return window.localStorage.getItem(SAVED_SHEET_ID_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [metadata, setMetadata] = useState<SpreadsheetMetadata | null>(null);
  const [previewTab, setPreviewTab] = useState<string>('');
  const [previewRows, setPreviewRows] = useState<string[][]>([]);
  const [pullDataTab, setPullDataTab] = useState<string>('');
  const [pullArchiveTab, setPullArchiveTab] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [confirmRequest, setConfirmRequest] = useState<SheetsConfirmationRequest | null>(null);

  const selectedArea = useMemo(
    () => state.areas.find((a) => a.id === selectedAreaId) ?? state.areas[0] ?? null,
    [state.areas, selectedAreaId],
  );

  // Sync default selected tabs whenever spreadsheet metadata updates
  useEffect(() => {
    if (!metadata || metadata.sheets.length === 0) return;
    const titles = metadata.sheets.map((s) => s.title);
    setPreviewTab((prev) => (prev && titles.includes(prev) ? prev : titles[0]));
    setPullDataTab((prev) => {
      if (prev && titles.includes(prev)) return prev;
      return titles.find((t) => t.toUpperCase() === SHEET_TABS.DATA) ?? titles[0];
    });
    setPullArchiveTab((prev) => {
      if (prev && titles.includes(prev)) return prev;
      return titles.find((t) => t.toUpperCase() === SHEET_TABS.ARCHIVE) ?? '';
    });
  }, [metadata]);

  const handleApiError = (err: unknown) => {
    if (err instanceof SheetsApiError && err.status === 401) {
      clearAccessToken();
      onAuthExpired();
    }
    setStatusMessage({
      type: 'err',
      text: err instanceof Error ? err.message : 'Đã xảy ra lỗi khi kết nối Google Sheets.',
    });
  };

  const requireToken = async (): Promise<string | null> => {
    const token = await getAccessToken();
    if (!token) {
      onAuthExpired();
      setStatusMessage({
        type: 'err',
        text: 'Vui lòng đăng nhập bằng tài khoản Google trước khi thao tác với Google Sheets.',
      });
      return null;
    }
    return token;
  };

  const saveLinkedSpreadsheetId = (id: string) => {
    try {
      window.localStorage.setItem(SAVED_SHEET_ID_KEY, id);
    } catch {
      // ignore storage errors
    }
  };

  const loadTabPreview = async (sheetId: string, tabTitle: string, token: string) => {
    setLoadingPreview(true);
    try {
      const rows = await fetchSheetValues(sheetId, tabTitle, token, 'A1:L40');
      setPreviewRows(rows);
    } catch (err) {
      handleApiError(err);
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleConnectSpreadsheet = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const id = extractSpreadsheetId(sheetUrlInput);
    if (!id) {
      setStatusMessage({
        type: 'err',
        text: 'Liên kết hoặc Spreadsheet ID không hợp lệ. Hãy dán URL dạng https://docs.google.com/spreadsheets/d/...',
      });
      return;
    }

    const token = await requireToken();
    if (!token) return;

    setBusy(true);
    setStatusMessage(null);
    try {
      const meta = await fetchSpreadsheetMetadata(id, token);
      setMetadata(meta);
      saveLinkedSpreadsheetId(meta.spreadsheetId);
      setSheetUrlInput(meta.spreadsheetId);
      const firstTab = meta.sheets[0]?.title;
      if (firstTab) {
        await loadTabPreview(meta.spreadsheetId, firstTab, token);
      }
      setStatusMessage({
        type: 'ok',
        text: `Đã kết nối thành công bảng tính "${meta.title}" (${meta.sheets.length} trang tính).`,
      });
    } catch (err) {
      handleApiError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleSelectPreviewTab = async (tabTitle: string) => {
    setPreviewTab(tabTitle);
    if (!metadata) return;
    const token = await requireToken();
    if (!token) return;
    await loadTabPreview(metadata.spreadsheetId, tabTitle, token);
  };

  const requestCreateSpreadsheet = () => {
    const newTitle = `PHIẾU THEO DÕI 5S (BHVS 002/1) — ${formatMonthLabel(monthKey)}`;
    setConfirmRequest({
      title: 'Tạo bảng tính Google Sheets 5S mới?',
      description:
        'Hệ thống sẽ tạo một tệp Google Sheets mới trong tài khoản Google của bạn và ghi toàn bộ dữ liệu 5S hiện tại vào 4 trang tính chuẩn.',
      affectedDetails: [
        `Tên bảng tính mới: ${newTitle}`,
        `Trang BHVS 002/1: Ma trận chấm điểm tháng ${monthKey} của khu vực ${selectedArea?.name ?? 'đang chọn'}`,
        `Trang DATA: ${state.areas.length} khu vực và ${state.items.length} hạng mục kiểm tra`,
        `Trang LƯU TRỮ 5S: ${Object.keys(state.checks).length} bản ghi JSON đồng bộ`,
        `Trang MINH CHỨNG 5S: ${Object.keys(state.evidence).length} ghi nhận minh chứng`,
      ],
      confirmLabel: 'Xác nhận tạo bảng tính',
      tone: 'primary',
      onConfirm: async () => {
        const token = await requireToken();
        if (!token) {
          setConfirmRequest(null);
          return;
        }
        setBusy(true);
        setStatusMessage(null);
        try {
          const created = await createFiveSSpreadsheet(
            state,
            monthKey,
            selectedArea?.id ?? '',
            token,
          );
          setMetadata(created);
          saveLinkedSpreadsheetId(created.spreadsheetId);
          setSheetUrlInput(created.spreadsheetId);
          await loadTabPreview(created.spreadsheetId, SHEET_TABS.BHVS, token);
          setStatusMessage({
            type: 'ok',
            text: `Đã tạo và đồng bộ thành công bảng tính "${created.title}".`,
          });
        } catch (err) {
          handleApiError(err);
        } finally {
          setBusy(false);
          setConfirmRequest(null);
        }
      },
    });
  };

  const requestPushToSpreadsheet = () => {
    if (!metadata) return;
    setConfirmRequest({
      title: 'Ghi đè dữ liệu lên Google Sheets?',
      description: `Thao tác này sẽ xóa dữ liệu cũ trong 4 trang tính chuẩn trên tệp "${metadata.title}" và ghi lại toàn bộ dữ liệu 5S hiện tại từ ứng dụng.`,
      affectedDetails: [
        `Tệp đích: ${metadata.title} (${metadata.spreadsheetId})`,
        `Ghi đè trang "${SHEET_TABS.BHVS}" (khu vực: ${selectedArea?.name ?? '—'}, ${formatMonthLabel(monthKey)})`,
        `Ghi đè trang "${SHEET_TABS.DATA}" (${state.areas.length} khu vực, ${state.items.length} hạng mục)`,
        `Ghi đè trang "${SHEET_TABS.ARCHIVE}" (${Object.keys(state.checks).length} chuỗi JSON) & "${SHEET_TABS.EVIDENCE}"`,
      ],
      confirmLabel: 'Xác nhận ghi lên Google Sheets',
      tone: 'warning',
      onConfirm: async () => {
        const token = await requireToken();
        if (!token) {
          setConfirmRequest(null);
          return;
        }
        setBusy(true);
        setStatusMessage(null);
        try {
          const { updatedMetadata, updatedCells } = await syncFiveSStateToSpreadsheet(
            metadata,
            state,
            monthKey,
            selectedArea?.id ?? '',
            token,
          );
          setMetadata(updatedMetadata);
          await loadTabPreview(
            updatedMetadata.spreadsheetId,
            previewTab || SHEET_TABS.BHVS,
            token,
          );
          setStatusMessage({
            type: 'ok',
            text: `Đã đồng bộ thành công lên "${updatedMetadata.title}" (${updatedCells} ô được cập nhật).`,
          });
        } catch (err) {
          handleApiError(err);
        } finally {
          setBusy(false);
          setConfirmRequest(null);
        }
      },
    });
  };

  const requestPullFromSpreadsheet = () => {
    if (!metadata || !pullDataTab) return;
    setConfirmRequest({
      title: 'Tải và cập nhật dữ liệu từ Google Sheets?',
      description: `Ứng dụng sẽ đọc dữ liệu từ bảng tính "${metadata.title}" và cập nhật lại danh mục khu vực, hạng mục và trạng thái chấm 5S đang hiển thị.`,
      affectedDetails: [
        `Đọc danh mục khu vực & hạng mục từ trang: "${pullDataTab}"`,
        pullArchiveTab
          ? `Đọc dữ liệu trạng thái checkbox JSON từ trang: "${pullArchiveTab}"`
          : 'Không nhập trạng thái checkbox (chỉ nhập danh mục DATA)',
        'Dữ liệu hiện tại trên trình duyệt sẽ được thay thế bởi dữ liệu đọc được từ Google Sheets.',
      ],
      confirmLabel: 'Xác nhận tải về ứng dụng',
      tone: 'warning',
      onConfirm: async () => {
        const token = await requireToken();
        if (!token) {
          setConfirmRequest(null);
          return;
        }
        setBusy(true);
        setStatusMessage(null);
        try {
          const result = await pullFiveSStateFromSpreadsheet(
            metadata,
            pullDataTab,
            pullArchiveTab || null,
            state,
            token,
          );
          onImportState(result.nextState);
          setStatusMessage({
            type: 'ok',
            text: `Đã tải về thành công ${result.importedAreas} khu vực, ${result.importedItems} hạng mục và ${result.importedArchives} bản ghi lưu trữ từ Google Sheets.`,
          });
        } catch (err) {
          handleApiError(err);
        } finally {
          setBusy(false);
          setConfirmRequest(null);
        }
      },
    });
  };

  const isAuthenticated = Boolean(user && !needsAuth);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-slate-500">
            <span className="font-semibold text-teal-800">GOOGLE SHEETS</span> · Kết nối &amp; đồng bộ hai chiều với bảng tính trực tuyến
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Đồng bộ Google Sheets — Phiếu theo dõi 5S
          </h1>
        </div>

        {isAuthenticated && user && (
          <div className="flex items-center gap-3">
            <div className="text-right min-w-0">
              <div className="text-xs font-semibold text-slate-900 truncate">
                {user.displayName || 'Tài khoản Google'}
              </div>
              <div className="text-[11px] text-slate-500 truncate">{user.email}</div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Đăng xuất
            </button>
          </div>
        )}
      </div>

      {/* Read-only lock for non-admin users */}
      {!canManageCatalog ? (
        <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
          <div className="max-w-2xl flex items-start gap-3">
            <Lock className="w-5 h-5 text-slate-500 shrink-0 mt-0.5" />
            <div className="space-y-1.5">
              <h2 className="text-base font-bold text-slate-900">
                Đồng bộ Google Sheets chỉ dành cho Quản trị viên
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Tài khoản của bạn đang ở chế độ chỉ xem đối với chức năng đồng bộ Google Sheets và
                nhập/xuất dữ liệu hệ thống. Vui lòng liên hệ Quản trị viên nếu cần đồng bộ bảng tính.
              </p>
            </div>
          </div>
        </section>
      ) : !isAuthenticated ? (
        <section
          aria-labelledby="gsheets-auth-heading"
          className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8"
        >
          <div className="max-w-2xl space-y-4">
            <h2 id="gsheets-auth-heading" className="text-lg font-bold text-slate-900">
              Kết nối tài khoản Google để sử dụng Google Sheets
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Đăng nhập bằng tài khoản Google để tạo bảng tính <span className="font-mono">BHVS 002/1</span> mới, kết nối với tệp Google Sheets có sẵn của doanh nghiệp, đẩy dữ liệu chấm 5S lên các trang tính (<span className="font-mono">BHVS 002/1</span>, <span className="font-mono">DATA</span>, <span className="font-mono">LƯU TRỮ 5S</span>, <span className="font-mono">MINH CHỨNG 5S</span>) hoặc tải dữ liệu trực tiếp về ứng dụng.
            </p>

            <div className="pt-2">
              <GoogleSignInButton
                onClick={onLogin}
                disabled={isLoggingIn}
                label={isLoggingIn ? 'Đang kết nối Google...' : 'Sign in with Google'}
              />
            </div>

            {authError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3.5"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{authError}</span>
              </div>
            )}

            <div className="pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-slate-600">
              <div>
                <div className="font-semibold text-slate-900">Tạo file chuẩn 5S</div>
                <p className="mt-1">Khởi tạo sẵn 4 trang tính BHVS 002/1, DATA, LƯU TRỮ 5S và MINH CHỨNG 5S.</p>
              </div>
              <div>
                <div className="font-semibold text-slate-900">Đồng bộ hai chiều</div>
                <p className="mt-1">Đọc danh mục thiết bị từ Google Sheets hoặc ghi kết quả chấm mới nhất lên bảng tính.</p>
              </div>
              <div>
                <div className="font-semibold text-slate-900">Xác nhận trước khi ghi</div>
                <p className="mt-1">Mọi thao tác tạo mới hoặc ghi đè dữ liệu đều yêu cầu xác nhận rõ ràng trước khi thực hiện.</p>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <div className="space-y-6">
          {/* Status Banner */}
          {statusMessage && (
            <div
              role="status"
              className={`flex items-start gap-2.5 px-4 py-3 rounded-lg border text-xs font-medium ${
                statusMessage.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              {statusMessage.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{statusMessage.text}</span>
            </div>
          )}

          {/* Connect Existing or Create New Spreadsheet */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Kết nối hoặc khởi tạo bảng tính Google Sheets
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Dán URL (hoặc Spreadsheet ID) của tệp Google Sheets hiện có, hoặc tạo mới một bảng tính 5S chuẩn
                </p>
              </div>

              <button
                type="button"
                onClick={requestCreateSpreadsheet}
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 whitespace-nowrap shrink-0 self-start lg:self-auto"
              >
                <FilePlus2 className="w-4 h-4" />
                Tạo Google Sheet 5S mới
              </button>
            </div>

            <form
              onSubmit={handleConnectSpreadsheet}
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
            >
              <div className="relative flex-1">
                <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={sheetUrlInput}
                  onChange={(e) => setSheetUrlInput(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/1AbC.../edit hoặc Spreadsheet ID"
                  aria-label="Liên kết hoặc ID Google Sheets"
                  className="w-full pl-9 pr-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />
                Kết nối bảng tính
              </button>
            </form>
          </section>

          {/* Connected Spreadsheet Actions & Live Tab Preview */}
          {metadata && (
            <>
              <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-xs text-slate-500">
                      Đang kết nối · <span className="font-mono">{metadata.spreadsheetId}</span>
                    </div>
                    <h2 className="text-base font-bold text-slate-900 mt-0.5 truncate">
                      {metadata.title}
                    </h2>
                  </div>

                  <a
                    href={metadata.spreadsheetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 whitespace-nowrap"
                  >
                    Mở trong Google Sheets
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>

                {/* Sync Controls Grid: Push Up vs Pull Down */}
                <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
                  {/* Push Up */}
                  <div className="p-6 space-y-4">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Đẩy dữ liệu từ ứng dụng lên Google Sheets
                      </h3>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                        Đồng bộ toàn bộ ma trận <span className="font-mono">BHVS 002/1</span> ({selectedArea?.code} · {formatMonthLabel(monthKey)}), danh mục <span className="font-mono">DATA</span>, chuỗi JSON <span className="font-mono">LƯU TRỮ 5S</span> và thông tin <span className="font-mono">MINH CHỨNG 5S</span> lên bảng tính.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={requestPushToSpreadsheet}
                      disabled={busy}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 whitespace-nowrap"
                    >
                      <UploadCloud className="w-4 h-4" />
                      Ghi dữ liệu lên Google Sheets
                    </button>
                  </div>

                  {/* Pull Down */}
                  <div className="p-6 space-y-4">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Tải dữ liệu từ Google Sheets về ứng dụng
                      </h3>
                      <p className="text-xs text-slate-600 mt-1">
                        Chọn đúng tên trang tính có trong bảng tính hiện tại để đọc danh mục và trạng thái chấm 5S.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="pull-data-tab"
                          className="block text-xs font-medium text-slate-700 mb-1"
                        >
                          Trang danh mục (DATA)
                        </label>
                        <select
                          id="pull-data-tab"
                          value={pullDataTab}
                          onChange={(e) => setPullDataTab(e.target.value)}
                          className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                        >
                          {metadata.sheets.map((s) => (
                            <option key={s.sheetId} value={s.title}>
                              {s.title}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="pull-archive-tab"
                          className="block text-xs font-medium text-slate-700 mb-1"
                        >
                          Trang lưu trữ JSON (tùy chọn)
                        </label>
                        <select
                          id="pull-archive-tab"
                          value={pullArchiveTab}
                          onChange={(e) => setPullArchiveTab(e.target.value)}
                          className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                        >
                          <option value="">Không nhập trang lưu trữ</option>
                          {metadata.sheets.map((s) => (
                            <option key={s.sheetId} value={s.title}>
                              {s.title}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={requestPullFromSpreadsheet}
                      disabled={busy || !pullDataTab}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
                    >
                      <DownloadCloud className="w-4 h-4" />
                      Tải dữ liệu về ứng dụng
                    </button>
                  </div>
                </div>
              </section>

              {/* Live Tab Data Preview */}
              <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Table2 className="w-4 h-4 text-slate-500" />
                    <h3 className="text-sm font-bold text-slate-900">
                      Xem trực tiếp nội dung trang tính ({metadata.sheets.length} trang)
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
                    {metadata.sheets.map((s) => (
                      <button
                        key={s.sheetId}
                        type="button"
                        onClick={() => handleSelectPreviewTab(s.title)}
                        className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          previewTab === s.title
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {s.title}
                      </button>
                    ))}
                  </div>
                </div>

                {loadingPreview ? (
                  <div className="p-10 text-center text-xs text-slate-500">
                    Đang tải dữ liệu từ trang tính "{previewTab}"...
                  </div>
                ) : previewRows.length === 0 ? (
                  <div className="p-10 text-center text-xs text-slate-500">
                    Trang tính "{previewTab}" hiện chưa có dữ liệu.
                  </div>
                ) : (
                  <div className="overflow-x-auto matrix-scroll">
                    <table className="w-full text-left border-collapse text-xs">
                      <tbody className="divide-y divide-slate-100">
                        {previewRows.slice(0, 25).map((row, rIdx) => (
                          <tr
                            key={rIdx}
                            className={rIdx === 0 ? 'bg-slate-50 font-semibold text-slate-700' : 'hover:bg-slate-50/70'}
                          >
                            <td className="py-2 px-3 font-mono text-[11px] text-slate-400 border-r border-slate-200 w-10 text-center tabular-nums">
                              {rIdx + 1}
                            </td>
                            {row.map((cell, cIdx) => (
                              <td
                                key={cIdx}
                                className="py-2 px-3 border-r border-slate-100 max-w-[260px] truncate text-slate-700"
                                title={cell}
                              >
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      )}

      <SheetsConfirmDialog
        request={confirmRequest}
        busy={busy}
        onCancel={() => !busy && setConfirmRequest(null)}
      />
    </div>
  );
}
