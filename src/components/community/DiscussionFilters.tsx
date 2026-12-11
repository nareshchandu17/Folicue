import React from 'react';
import {
  Search,
  X,
  Flame,
  Clock,
  HelpCircle,
  CheckCircle2,
  UserCheck,
  Sparkles,
  Flower2,
  Leaf,
  MessageSquare,
  Lightbulb,
  Loader2,
} from 'lucide-react';
import type { ForumCategory } from '../../types/forum';
import type { ForumSortOption } from '../../hooks/useForum';

interface DiscussionFiltersProps {
  activeCategory: ForumCategory;
  onSelectCategory: (cat: ForumCategory) => void;
  sortBy: ForumSortOption;
  onSelectSort: (sort: ForumSortOption) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  isSearching?: boolean;
}

const CATEGORY_TABS: {
  id: ForumCategory;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'all', label: 'All discussions', icon: Sparkles },
  { id: 'question', label: 'Questions', icon: HelpCircle },
  { id: 'identification', label: 'Plant ID', icon: Leaf },
  { id: 'showcase', label: 'Garden showcases', icon: Flower2 },
  { id: 'discussion', label: 'General', icon: MessageSquare },
  { id: 'tip', label: 'Tips (archive)', icon: Lightbulb },
];

const SORT_OPTIONS: {
  id: ForumSortOption;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'trending', label: 'Trending', icon: Flame },
  { id: 'newest', label: 'Newest', icon: Clock },
  { id: 'unanswered', label: 'Unanswered', icon: HelpCircle },
  { id: 'solved', label: 'Solved', icon: CheckCircle2 },
  { id: 'my-posts', label: 'My posts', icon: UserCheck },
];

export const DiscussionFilters: React.FC<DiscussionFiltersProps> = ({
  activeCategory,
  onSelectCategory,
  sortBy,
  onSelectSort,
  searchQuery,
  onSearchChange,
  isSearching = false,
}) => {
  return (
    <div className="space-y-3">
      {/* Category Filters (horizontally scrollable on mobile) */}
      <div
        className="flex items-center gap-2 overflow-x-auto pb-1 hide-scrollbar"
        role="group"
        aria-label="Filter discussions by category"
      >
        {CATEGORY_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeCategory === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-pressed={isActive}
              onClick={() => onSelectCategory(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] ${
                isActive
                  ? 'bg-[var(--primary)] text-[var(--surface)] border-[var(--primary)]'
                  : 'bg-[var(--surface)] text-[#425449] border-[var(--border)] hover:border-[var(--primary)]/40 hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Search & Sort Bar */}
      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1 min-w-0">
          <Search
            className="w-4 h-4 text-[#5A6D57] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            aria-label="Search discussions"
            placeholder="Search discussions, plant species, or tags..."
            className="w-full bg-[var(--surface-muted)] border border-[var(--border)] rounded-xl pl-9 pr-9 py-2 text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-[#5A6D57] focus:outline-none focus:border-[var(--primary)] focus:bg-[var(--surface)] transition-colors"
          />
          {isSearching ? (
            <Loader2
              className="w-4 h-4 text-[var(--primary)] animate-spin absolute right-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
          ) : (
            searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Clear search"
                className="p-1 rounded-md text-[#5A6D57] hover:text-[var(--text-primary)] absolute right-2 top-1/2 -translate-y-1/2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )
          )}
        </div>

        <div
          className="flex items-center gap-1 overflow-x-auto hide-scrollbar"
          role="group"
          aria-label="Sort discussions"
        >
          {SORT_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const isSelected = sortBy === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectSort(opt.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] ${
                  isSelected
                    ? 'bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--primary)]/25'
                    : 'text-[#425449] hover:text-[var(--text-primary)] hover:bg-[var(--surface-muted)] border border-transparent'
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
