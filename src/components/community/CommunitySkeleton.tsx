import React from 'react';

export const CommunitySkeleton: React.FC<{ count?: number }> = ({ count = 4 }) => {
  return (
    <div className="space-y-4" role="status" aria-label="Loading community content">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-5 space-y-3 animate-pulse"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-[var(--surface-muted)]" />
              <div className="space-y-1.5">
                <div className="h-3 w-28 rounded bg-[var(--surface-muted)]" />
                <div className="h-2.5 w-20 rounded bg-[var(--surface-muted)]" />
              </div>
            </div>
            <div className="h-5 w-20 rounded-full bg-[var(--surface-muted)]" />
          </div>
          <div className="h-4 w-3/4 rounded bg-[var(--surface-muted)]" />
          <div className="space-y-1.5">
            <div className="h-3 w-full rounded bg-[var(--surface-muted)]" />
            <div className="h-3 w-5/6 rounded bg-[var(--surface-muted)]" />
          </div>
        </div>
      ))}
    </div>
  );
};
