import { AlertTriangle, X } from 'lucide-react';

export interface SheetsConfirmationRequest {
  title: string;
  description: string;
  affectedDetails: string[];
  confirmLabel: string;
  tone?: 'primary' | 'warning';
  onConfirm: () => Promise<void> | void;
}

interface SheetsConfirmDialogProps {
  request: SheetsConfirmationRequest | null;
  busy: boolean;
  onCancel: () => void;
}

export function SheetsConfirmDialog({
  request,
  busy,
  onCancel,
}: SheetsConfirmDialogProps) {
  if (!request) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheets-confirm-title"
    >
      <div className="w-full max-w-lg rounded-xl bg-white border border-slate-200 shadow-lg">
        <div className="flex items-start justify-between gap-3 px-6 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <AlertTriangle
              className={`w-5 h-5 shrink-0 ${
                request.tone === 'warning' ? 'text-amber-600' : 'text-teal-700'
              }`}
            />
            <h2 id="sheets-confirm-title" className="text-base font-bold text-slate-900">
              {request.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            aria-label="Đóng hộp thoại xác nhận"
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <p className="text-sm text-slate-700 leading-relaxed">{request.description}</p>

          {request.affectedDetails.length > 0 && (
            <ul className="space-y-1.5 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-4">
              {request.affectedDetails.map((detail, idx) => (
                <li key={idx} className="leading-relaxed">
                  • {detail}
                </li>
              ))}
            </ul>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onCancel}
              disabled={busy}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
            >
              Hủy bỏ
            </button>
            <button
              type="button"
              onClick={request.onConfirm}
              disabled={busy}
              className={`px-4 py-2 text-sm font-semibold text-white rounded-lg disabled:opacity-60 whitespace-nowrap ${
                request.tone === 'warning'
                  ? 'bg-amber-700 hover:bg-amber-800'
                  : 'bg-teal-700 hover:bg-teal-800'
              }`}
            >
              {busy ? 'Đang xử lý...' : request.confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
