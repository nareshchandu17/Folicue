import React from 'react';

export const PageSkeleton: React.FC = () => {
  return (
    <div
      className="w-full max-w-6xl mx-auto p-2 md:p-4 space-y-5"
      role="status"
      aria-label="Loading page"
    >
      {/* Header / Masthead Skeleton */}
      <div className="rounded-[var(--radius-card)] bg-[var(--surface)] border border-[var(--border)] p-5 md:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2.5 flex-1">
          <div className="h-3 w-24 rounded-full skeleton-shimmer" />
          <div className="h-7 w-56 rounded-xl skeleton-shimmer" />
          <div className="h-3.5 w-80 max-w-full rounded-lg skeleton-shimmer" />
        </div>
        <div className="h-9 w-32 rounded-xl skeleton-shimmer shrink-0" />
      </div>

      {/* Content Grid Skeleton */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="md:col-span-2 rounded-[var(--radius-card)] bg-[var(--surface)] border border-[var(--border)] p-5 space-y-4">
          <div className="h-44 w-full rounded-2xl skeleton-shimmer" />
          <div className="space-y-2">
            <div className="h-5 w-48 rounded-lg skeleton-shimmer" />
            <div className="h-3.5 w-full rounded-lg skeleton-shimmer" />
            <div className="h-3.5 w-4/5 rounded-lg skeleton-shimmer" />
          </div>
        </div>

        <div className="rounded-[var(--radius-card)] bg-[var(--surface)] border border-[var(--border)] p-5 space-y-3.5">
          <div className="h-4 w-28 rounded-lg skeleton-shimmer" />
          <div className="h-16 w-full rounded-2xl skeleton-shimmer" />
          <div className="h-16 w-full rounded-2xl skeleton-shimmer" />
          <div className="h-16 w-full rounded-2xl skeleton-shimmer" />
        </div>
      </div>
    </div>
  );
};
