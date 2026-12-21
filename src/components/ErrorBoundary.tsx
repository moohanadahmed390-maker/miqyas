import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Unexpected application error' };
  }

  componentDidCatch(error: Error) {
    console.error('Application boundary caught:', error);
  }

  handleRetry = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-canvas p-6">
          <div className="max-w-lg w-full bg-surface border border-border-hairline rounded-xl p-8 text-center space-y-5">
            <div className="w-12 h-12 rounded-full bg-crimson-soft text-crimson-brand flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-2">
              <h1 className="text-xl font-bold text-ink">
                تعذّر عرض هذه الصفحة
              </h1>
              <p className="text-sm text-ink-secondary">
                حدث خطأ غير متوقع أو انقطع الاتصال بالخادم. يمكنك إعادة المحاولة دون فقدان جلستك.
              </p>
              <p className="text-xs text-ink-muted break-words font-data">
                {this.state.message}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={this.handleRetry}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-on-navy bg-navy rounded-lg hover:bg-navy-hover transition-colors"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                <span>إعادة المحاولة</span>
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-5 py-2.5 text-sm font-medium text-ink-secondary bg-surface-muted border border-border-hairline rounded-lg hover:bg-border-hairline transition-colors"
              >
                تحديث الصفحة
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
