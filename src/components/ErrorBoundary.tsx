import React from 'react';
import { AlertTriangle, RefreshCw, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isPermissionError: boolean;
  isQuotaError: boolean;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      message: '',
      isPermissionError: false,
      isQuotaError: false,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const raw = error?.message || 'Đã xảy ra lỗi không mong muốn.';
    const lower = raw.toLowerCase();
    const isPermissionError =
      lower.includes('permission') || lower.includes('insufficient permissions');
    const isQuotaError = lower.includes('quota') || lower.includes('resource-exhausted');

    let friendly = 'Ứng dụng gặp sự cố trong quá trình xử lý dữ liệu.';
    if (isPermissionError) {
      friendly =
        'Tài khoản hiện tại không đủ quyền thực hiện thao tác dữ liệu này. Vui lòng liên hệ quản trị viên để kiểm tra phân quyền.';
    } else if (isQuotaError) {
      friendly =
        'Hệ thống đã đạt giới hạn lượt truy cập miễn phí trong ngày của cơ sở dữ liệu. Vui lòng thử lại sau.';
    }

    return {
      hasError: true,
      message: friendly,
      isPermissionError,
      isQuotaError,
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('ErrorBoundary caught error:', error, info);
  }

  private handleReset = () => {
    this.setState({
      hasError: false,
      message: '',
      isPermissionError: false,
      isQuotaError: false,
    });
  };

  private handleReload = () => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen min-h-dvh bg-[#F6F8F9] text-slate-900 flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-start gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 border border-amber-200/70">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h1 className="text-base font-bold text-slate-900">
                  {this.state.isPermissionError
                    ? 'Không đủ quyền truy cập'
                    : this.state.isQuotaError
                      ? 'Tạm thời hết hạn mức truy cập'
                      : 'Đã xảy ra lỗi hệ thống'}
                </h1>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  {this.state.message}
                </p>
              </div>
            </div>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={this.handleReset}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                <RotateCcw className="h-4 w-4" />
                Thử lại
              </button>
              <button
                type="button"
                onClick={this.handleReload}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#115E59] transition-colors whitespace-nowrap"
              >
                <RefreshCw className="h-4 w-4" />
                Tải lại trang
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
