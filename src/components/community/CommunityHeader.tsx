import React from 'react';
import { MessageSquarePlus, Lightbulb, ShieldCheck, ShieldAlert } from 'lucide-react';
import type { CommunitySection } from './CommunityNavigation';

interface CommunityHeaderProps {
  activeSection: CommunitySection;
  isUserMod: boolean;
  pendingReportsCount: number;
  onOpenGuidelines: () => void;
  onOpenModeration: () => void;
  onCreateAction: () => void;
}

export const CommunityHeader: React.FC<CommunityHeaderProps> = ({
  activeSection,
  isUserMod,
  pendingReportsCount,
  onOpenGuidelines,
  onOpenModeration,
  onCreateAction,
}) => {
  return (
    <header className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-5 sm:p-6 shadow-[var(--shadow)]">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-3xl sm:text-4xl font-normal text-[var(--text-primary)] tracking-tight leading-tight">
            Community
          </h1>
          <p className="text-sm text-[#425449]">
            Learn together, share your garden, and help others grow.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap shrink-0">
          <button
            type="button"
            onClick={onOpenGuidelines}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--surface-muted)] hover:bg-[var(--border)] text-[#202B26] border border-[var(--border)] text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
          >
            <ShieldCheck className="w-4 h-4 text-[var(--primary)]" aria-hidden="true" />
            <span>Guidelines</span>
          </button>

          {isUserMod && (
            <button
              type="button"
              onClick={onOpenModeration}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--warning-bg)] hover:bg-amber-200/70 text-amber-900 border border-amber-300 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
            >
              <ShieldAlert className="w-4 h-4 text-amber-800" aria-hidden="true" />
              <span>Moderation Queue</span>
              {pendingReportsCount > 0 && (
                <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-amber-700 text-white text-[10px] font-bold leading-none">
                  {pendingReportsCount}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onCreateAction}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--primary)] hover:bg-[#213712] text-[var(--surface)] text-xs sm:text-sm font-semibold transition-colors shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-offset-2"
          >
            {activeSection === 'discussions' ? (
              <>
                <MessageSquarePlus className="w-4 h-4" aria-hidden="true" />
                <span>New Discussion</span>
              </>
            ) : (
              <>
                <Lightbulb className="w-4 h-4" aria-hidden="true" />
                <span>Share a Tip</span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
