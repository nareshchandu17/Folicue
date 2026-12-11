import React from 'react';
import { Search, X, Award, Lightbulb, Loader2, SearchX } from 'lucide-react';
import type { CommunityTip } from '../../services/communityTips';
import { TipCard } from './TipCard';
import { CommunitySkeleton } from './CommunitySkeleton';
import { CommunityEmptyState } from './CommunityEmptyState';

interface TipsFeedProps {
  tips: CommunityTip[];
  isLoading: boolean;
  isLoadingMore: boolean;
  hasMore: boolean;
  activeCategory: string;
  curatedOnly: boolean;
  searchQuery: string;
  voteError: string | null;
  currentUid?: string;
  isModerator: boolean;
  onSelectCategory: (cat: string) => void;
  onToggleCurated: () => void;
  onSearchChange: (q: string) => void;
  onClearVoteError: () => void;
  onLoadMore: () => void;
  onSelectTip: (tip: CommunityTip) => void;
  onVote: (tipId: string, type: 'up' | 'down') => void;
  onEditTip: (tip: CommunityTip) => void;
  onDeleteTip: (tipId: string) => void;
  onCurateTip: (tipId: string, isCurated: boolean) => void;
  onCreateTip: () => void;
}

const TIP_CATEGORIES = ['All', 'Watering', 'Light', 'Soil', 'Pests', 'General'];

export const TipsFeed: React.FC<TipsFeedProps> = ({
  tips,
  isLoading,
  isLoadingMore,
  hasMore,
  activeCategory,
  curatedOnly,
  searchQuery,
  voteError,
  currentUid,
  isModerator,
  onSelectCategory,
  onToggleCurated,
  onSearchChange,
  onClearVoteError,
  onLoadMore,
  onSelectTip,
  onVote,
  onEditTip,
  onDeleteTip,
  onCurateTip,
  onCreateTip,
}) => {
  return (
    <div className="space-y-4">
      {/* Category & Search Controls */}
      <div className="space-y-3">
        <div
          className="flex items-center gap-2 overflow-x-auto pb-1 hide-scrollbar"
          role="group"
          aria-label="Filter tips by category"
        >
          {TIP_CATEGORIES.map((cat) => {
            const active = activeCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectCategory(cat)}
                className={`px-3.5 py-2 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors ${
                  active
                    ? 'bg-[var(--primary)] text-[var(--surface)] border-[var(--primary)]'
                    : 'bg-[var(--surface)] text-[#425449] border-[var(--border)] hover:border-[var(--primary)]/40'
                }`}
              >
                {cat === 'General' ? 'General care' : cat}
              </button>
            );
          })}

          <button
            type="button"
            aria-pressed={curatedOnly}
            onClick={onToggleCurated}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors ${
              curatedOnly
                ? 'bg-[var(--primary-soft)] text-[var(--primary)] border-[var(--primary)]/30'
                : 'bg-[var(--surface)] text-[#425449] border-[var(--border)] hover:border-[var(--primary)]/40'
            }`}
          >
            <Award className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Curated by Folicue</span>
          </button>
        </div>

        <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#5A6D57] absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              aria-label="Search plant-care tips"
              placeholder="Search watering, light, soil, or pest tips..."
              className="w-full bg-[var(--surface-muted)] border border-[var(--border)] rounded-xl pl-9 pr-9 py-2 text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-[#5A6D57] focus:outline-none focus:border-[var(--primary)] focus:bg-[var(--surface)]"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear tip search"
                onClick={() => onSearchChange('')}
                className="p-1 rounded-md text-[#5A6D57] hover:text-[var(--text-primary)] absolute right-2 top-1/2 -translate-y-1/2"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>

      {voteError && (
        <div role="alert" className="p-3 rounded-xl bg-[var(--warning-bg)] border border-amber-300 text-amber-900 text-xs flex items-center justify-between gap-2">
          <span>{voteError}</span>
          <button type="button" onClick={onClearVoteError} aria-label="Dismiss message" className="p-1">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {isLoading ? (
        <CommunitySkeleton count={3} />
      ) : tips.length === 0 ? (
        searchQuery || activeCategory !== 'All' || curatedOnly ? (
          <CommunityEmptyState
            icon={SearchX}
            title="No matching tips found"
            description="Try a different keyword or reset your category filter."
            primaryAction={{
              label: 'Reset filters',
              onClick: () => {
                onSearchChange('');
                onSelectCategory('All');
                if (curatedOnly) onToggleCurated();
              },
            }}
          />
        ) : (
          <CommunityEmptyState
            icon={Lightbulb}
            title="No plant-care tips yet"
            description="Share practical watering, soil, or lighting advice to help fellow gardeners."
            primaryAction={{ label: 'Share a Tip', onClick: onCreateTip }}
          />
        )
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {tips.map((tip) => (
              <TipCard
                key={tip.id}
                tip={tip}
                currentUid={currentUid}
                isModerator={isModerator}
                onSelect={onSelectTip}
                onVote={onVote}
                onEdit={onEditTip}
                onDelete={onDeleteTip}
                onCurate={onCurateTip}
              />
            ))}
          </div>

          {hasMore && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={onLoadMore}
                disabled={isLoadingMore}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--surface)] hover:bg-[var(--surface-muted)] text-[var(--primary)] border border-[var(--border)] text-xs font-semibold disabled:opacity-50"
              >
                {isLoadingMore ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Loading more tips...</span>
                  </>
                ) : (
                  <span>Load More Tips</span>
                )}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
