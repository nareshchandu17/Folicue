import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface CommunityErrorStateProps {
  message: string;
  onRetry?: () => void;
}

export const CommunityErrorState: React.FC<CommunityErrorStateProps> = ({
  message,
  onRetry,
}) => {
  return (
    <div
      role="alert"
      className="bg-rose-50/80 border border-rose-200 rounded-2xl p-6 text-center space-y-3"
    >
      <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center mx-auto">
        <AlertCircle className="w-5 h-5" aria-hidden="true" />
      </div>
      <div className="space-y-1 max-w-md mx-auto">
        <h3 className="text-sm font-bold text-rose-900">Unable to load content</h3>
        <p className="text-xs text-rose-800 leading-relaxed">{message}</p>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--surface)] border border-rose-300 text-rose-800 hover:bg-rose-100 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600"
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          Try again
        </button>
      )}
    </div>
  );
};
