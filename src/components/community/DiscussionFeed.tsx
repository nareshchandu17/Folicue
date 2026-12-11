import React from 'react';
import { Loader2, MessageSquare, SearchX } from 'lucide-react';
import type { ForumPost } from '../../types/forum';
import { DiscussionCard } from './DiscussionCard';
import { CommunitySkeleton } from './CommunitySkeleton';
import { CommunityEmptyState } from './CommunityEmptyState';
import { CommunityErrorState } from './CommunityErrorState';

interface DiscussionFeedProps {
  posts: ForumPost[];
  isLoading: boolean;
  isLoadingMore: boolean;
  hasMore: boolean;
  error: string | null;
  searchQuery: string;
  hasActiveFilters: boolean;
  likedPostIds: Set<string>;
  onLoadMore: () => void;
  onRetry: () => void;
  onClearFilters: () => void;
  onCreatePost: () => void;
  onToggleLike: (postId: string) => void;
  onSelectPost: (post: ForumPost) => void;
  onOpenReport: (targetType: 'post' | 'comment', targetId: string, title?: string) => void;
}

export const DiscussionFeed: React.FC<DiscussionFeedProps> = ({
  posts,
  isLoading,
  isLoadingMore,
  hasMore,
  error,
  searchQuery,
  hasActiveFilters,
  likedPostIds,
  onLoadMore,
  onRetry,
  onClearFilters,
  onCreatePost,
  onToggleLike,
  onSelectPost,
  onOpenReport,
}) => {
  if (isLoading) {
    return <CommunitySkeleton count={4} />;
  }

  if (error && posts.length === 0) {
    return <CommunityErrorState message={error} onRetry={onRetry} />;
  }

  if (posts.length === 0) {
    if (searchQuery || hasActiveFilters) {
      return (
        <CommunityEmptyState
          icon={SearchX}
          title="No matching discussions"
          description={
            searchQuery
              ? `No discussions matched "${searchQuery}". Try different keywords or clear your active filters.`
              : 'No discussions matched the selected category or filter.'
          }
          primaryAction={{ label: 'Clear filters', onClick: onClearFilters }}
          secondaryAction={{ label: 'New Discussion', onClick: onCreatePost }}
        />
      );
    }

    return (
      <CommunityEmptyState
        icon={MessageSquare}
        title="No discussions yet"
        description="Start a conversation, ask a plant-care question, or share a photo from your garden."
        primaryAction={{ label: 'Start a Discussion', onClick: onCreatePost }}
      />
    );
  }

  return (
    <div className="space-y-4">
      {error && (
        <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
          {error}
        </div>
      )}

      <div className="space-y-4">
        {posts.map((post) => (
          <DiscussionCard
            key={post.id}
            post={post}
            hasLiked={post.id ? likedPostIds.has(post.id) : false}
            onToggleLike={onToggleLike}
            onSelectPost={onSelectPost}
            onOpenReport={onOpenReport}
          />
        ))}
      </div>

      {hasMore && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={onLoadMore}
            disabled={isLoadingMore}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--surface)] hover:bg-[var(--surface-muted)] text-[var(--primary)] border border-[var(--border)] text-xs font-semibold transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
          >
            {isLoadingMore ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Loading more...</span>
              </>
            ) : (
              <span>Load More Discussions</span>
            )}
          </button>
        </div>
      )}
    </div>
  );
};
