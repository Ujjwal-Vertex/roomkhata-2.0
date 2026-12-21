import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const raw = error instanceof Error ? error.message : String(error || '');
    let friendly = 'An unexpected error occurred while rendering Room Khata.';
    if (raw.includes('permission-denied') || raw.includes('Missing or insufficient permissions')) {
      friendly = 'You do not have permission to view this section. Please reload or sign in again.';
    } else if (raw.includes('ChunkLoadError') || raw.includes('Failed to fetch dynamically imported module')) {
      friendly = 'A newer version of Room Khata is available. Tap Reload to refresh smoothly.';
    }
    return { hasError: true, message: friendly };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo) {
    console.error('RoomKhata ErrorBoundary caught:', error, info.componentStack);
  }

  private handleReload = () => {
    try {
      window.location.reload();
    } catch {
      this.setState({ hasError: false, message: '' });
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen flex items-center justify-center p-5 bg-slate-950 text-slate-100">
        <div className="w-full max-w-md rounded-3xl border border-white/10 bg-slate-900/90 p-6 text-center space-y-4 shadow-2xl">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-extrabold tracking-tight text-white">
              Something went wrong
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              {this.state.message}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              onClick={this.handleReload}
              className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Reload App</span>
            </button>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="flex-1 py-2.5 px-4 rounded-xl border border-white/15 hover:bg-white/10 text-slate-200 text-sm font-semibold transition-colors cursor-pointer"
            >
              Try Again
            </button>
          </div>
        </div>
      </div>
    );
  }
}
