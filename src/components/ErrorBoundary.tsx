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
      localStorage.removeItem('finance_sidebar_nav_groups_v1');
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
          <div className="h-full w-full rounded-[var(--pf-radius-card)] bg-[var(--pf-surface)] border border-[var(--pf-neg)]/35 p-4 flex flex-col justify-between text-[var(--pf-ink)]">
            <div className="flex items-center gap-2 text-[var(--pf-neg-ink)]">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span className="text-xs font-semibold">{this.props.cardTitle || 'Card Error'}</span>
            </div>
            <p className="text-[11px] text-[var(--pf-ink-muted)] my-2">
              Unable to display this card ({this.props.cardId}).
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, error: null, errorInfo: null })}
              className="px-2.5 py-1 text-[11px] rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)] hover:bg-[var(--pf-active-bg)] text-[var(--pf-ink)] border border-[var(--pf-border-strong)] transition-colors w-fit flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Retry Card</span>
            </button>
          </div>
        );
      }

      // Full-page error boundary fallback
      return (
        <div className="min-h-screen bg-[var(--pf-canvas)] text-[var(--pf-ink)] flex flex-col items-center justify-center p-6">
          <div className="max-w-md w-full bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-[var(--pf-radius-card)] p-6 sm:p-8 shadow-2xl text-center space-y-5">
            <div className="w-12 h-12 rounded-full bg-[var(--pf-neg-bg)] border border-[var(--pf-neg)]/30 text-[var(--pf-neg-ink)] flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div>
              <h2 className="text-lg font-bold tracking-tight text-[var(--pf-ink)]">Something went wrong</h2>
              <p className="text-xs text-[var(--pf-ink-sec)] mt-1">
                The application encountered an unexpected error during render. Your accounts and category rules are safe.
              </p>
            </div>

            {this.state.error && (
              <div className="p-3 bg-[var(--pf-canvas)] rounded-[var(--pf-radius-sm)] border border-[var(--pf-border)] text-left overflow-auto max-h-36">
                <p className="text-[11px] font-mono text-[var(--pf-neg-ink)] font-semibold">
                  {this.state.error.name}: {this.state.error.message}
                </p>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2 pt-2">
              <button
                type="button"
                onClick={this.handleReload}
                className="flex-1 px-4 py-2.5 rounded-[var(--pf-radius-btn)] bg-[var(--pf-pos)] hover:opacity-90 text-[var(--pf-on-pos)] font-semibold text-xs transition-opacity flex items-center justify-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Reload App</span>
              </button>
              <button
                type="button"
                onClick={this.handleResetAndReload}
                className="flex-1 px-4 py-2.5 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)] hover:bg-[var(--pf-active-bg)] text-[var(--pf-ink)] border border-[var(--pf-border-strong)] text-xs font-medium transition-colors flex items-center justify-center gap-2 cursor-pointer"
                title="Resets only dashboard layout preferences (preserves accounts, rules, and overrides)"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Layout &amp; Reload</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
