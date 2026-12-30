import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Something went wrong.' };
  }

  componentDidCatch(error: Error) {
    console.error('ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      let friendly = 'Unable to complete that action right now. Please refresh and try again.';
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed?.error && String(parsed.error).toLowerCase().includes('permission')) {
          friendly = 'You do not have permission for this action. Please sign in with an authorized account.';
        } else if (parsed?.error && String(parsed.error).toLowerCase().includes('quota')) {
          friendly = 'Daily free database quota reached. Quota resets automatically tomorrow (midnight Pacific).';
        }
      } catch {
        // Not a JSON Firestore error
      }
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#FAF8F4] px-6 text-[#1C241E]">
          <div className="max-w-md w-full bg-white border border-[#143326]/12 p-8 text-center">
            <h1 className="font-display text-3xl text-[#143326] mb-3">ZERO PEST Kerala</h1>
            <p className="text-sm text-[#5A645D] leading-relaxed mb-6">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-6 py-2.5 bg-[#143326] text-[#FAF8F4] text-sm font-medium hover:bg-[#0E261C] transition-colors cursor-pointer"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
