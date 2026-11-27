import React, { ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
  cardId?: string;
  cardTitle?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
    };
  }

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, errorInfo: null };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error caught by ErrorBoundary:', error, errorInfo);
    this.setState({ error, errorInfo });
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleResetAndReload = () => {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.toLowerCase().includes('finance') && k.toLowerCase().includes('layout')) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
      localStorage.removeItem('finance_dashboard_tab_layouts_v9');
      localStorage.removeItem('finance_dashboard_tab_layouts_stable');
      localStorage.removeItem('finance_dashboard_layout_v1');
      localStorage.removeItem('finance_layout_last_updated_at');
      localStorage.removeItem('finance_transaction_category_overrides');
      localStorage.removeItem('finance_learned_category_rules');
    } catch {}
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      // If wrapping an individual card:
      if (this.props.cardId) {
        return (
          <div className="h-full w-full rounded-2xl bg-[#18181B] border border-rose-500/30 p-4 flex flex-col justify-between text-[#F4F4F5]">
            <div className="flex items-center gap-2 text-rose-400">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span className="text-xs font-semibold">{this.props.cardTitle || 'Card Error'}</span>
            </div>
            <p className="text-[11px] text-zinc-400 my-2">
              Unable to display this card ({this.props.cardId}).
            </p>
            <button
              onClick={() => this.setState({ hasError: false, error: null })}
              className="px-2.5 py-1 text-[11px] rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 transition-colors w-fit flex items-center gap-1.5"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Retry Card</span>
            </button>
          </div>
        );
      }

      // Full-page error boundary fallback
      return (
        <div className="min-h-screen bg-[#0A0A0A] text-[#F4F4F5] flex flex-col items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#18181B] border border-[#27272A] rounded-2xl p-6 sm:p-8 shadow-2xl text-center space-y-5">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-400 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div>
              <h2 className="text-lg font-bold tracking-tight text-white">Something went wrong</h2>
              <p className="text-xs text-zinc-400 mt-1">
                The application encountered an unexpected error during render.
              </p>
            </div>

            {this.state.error && (
              <div className="p-3 bg-[#0A0A0A] rounded-xl border border-zinc-800 text-left overflow-auto max-h-36">
                <p className="text-[11px] font-mono text-rose-400 font-semibold">
                  {this.state.error.name}: {this.state.error.message}
                </p>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2 pt-2">
              <button
                onClick={this.handleReload}
                className="flex-1 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-semibold text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Reload App</span>
              </button>
              <button
                onClick={this.handleResetAndReload}
                className="flex-1 px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 text-xs font-medium transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Layout & Reload</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
