import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let friendly = error.message || 'An unexpected error occurred.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; path?: string };
      if (parsed?.error) {
        friendly = parsed.error.includes('Missing or insufficient permissions')
          ? 'Your account does not have permission to perform that cloud action. Please sign in with your authorized RJEY admin Google account.'
          : parsed.error;
      }
    } catch {
      // Non-JSON error message
    }
    return { hasError: true, message: friendly };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#f8f5f1] p-6 text-[#262321]">
          <div className="w-full max-w-md rounded-2xl border border-[#e9e1da] bg-white p-6 shadow-sm">
            <div className="mb-3 grid h-11 w-11 place-items-center rounded-xl bg-[#fff0f2] text-[#d4253a]">
              <AlertTriangle size={22} aria-hidden="true" />
            </div>
            <h1 className="text-lg font-bold text-[#262321]">Something went wrong</h1>
            <p className="mt-2 text-sm leading-relaxed text-[#667085]">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#c3430c] px-4 text-sm font-semibold text-white hover:bg-[#a93411]"
            >
              <RefreshCw size={15} aria-hidden="true" />
              Reload app
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
