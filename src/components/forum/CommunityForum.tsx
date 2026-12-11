import React, { useState } from 'react';
import { motion } from 'motion/react';
import { 
  MessageSquarePlus, 
  Search, 
  Filter, 
  ShieldCheck, 
  HelpCircle, 
  Flower2, 
  Lightbulb, 
  Leaf, 
  Flame, 
  Clock, 
  CheckCircle2, 
  UserCheck, 
  Sparkles, 
  AlertCircle,
  ShieldAlert,
  Loader2
} from 'lucide-react';
import { useForum, ForumSortOption } from '../../hooks/useForum';
import { ForumCategory, ForumPost, ReportReason } from '../../types/forum';
import { PostCard } from './PostCard';
import { CreatePostModal } from './CreatePostModal';
import { PostDetailModal } from './PostDetailModal';
import { ReportModal } from './ReportModal';
import { ModerationPanel } from './ModerationPanel';
import { CommunityGuidelinesModal } from './CommunityGuidelinesModal';
import { DashboardPlant } from '../../types/botanical';
import { EmptyState } from '../EmptyState';

interface CommunityForumProps {
  userPlants?: DashboardPlant[];
  onOpenAuthModal?: () => void;
}

const CATEGORY_TABS: { id: ForumCategory; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'all', label: 'All Discussions', icon: Sparkles },
  { id: 'question', label: 'Questions & Help', icon: HelpCircle },
  { id: 'showcase', label: 'Garden Showcases', icon: Flower2 },
  { id: 'tip', label: 'Tips & Guides', icon: Lightbulb },
  { id: 'identification', label: 'Plant ID', icon: Leaf },
];

export const CommunityForum: React.FC<CommunityForumProps> = ({
  userPlants = [],
  onOpenAuthModal
}) => {
  const {
    posts,
    isLoading,
    isLoadingMore,
    hasMore,
    loadMorePosts,
    loadPostById,
    activeCategory,
    setActiveCategory,
    sortBy,
    setSortBy,
    searchQuery,
    setSearchQuery,
    likedPostIds,
    isUserMod,
    pendingReports,
    isLoadingReports,
    handleCreatePost,
    handleUpdatePost,
    handleToggleLike,
    handleDeletePost,
    handleTogglePin,
    handleToggleSolve,
    handleHidePost,
    handleReportPost,
    handleActionReport,
    loadReports
  } = useForum();

  // Modals state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [selectedPost, setSelectedPostState] = useState<ForumPost | null>(null);
  const [isGuidelinesOpen, setIsGuidelinesOpen] = useState(false);
  const [isModPanelOpen, setIsModPanelOpen] = useState(false);

  const setSelectedPost = React.useCallback((post: ForumPost | null) => {
    setSelectedPostState(post);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (post?.id) {
        url.searchParams.set('post', post.id);
      } else {
        url.searchParams.delete('post');
      }
      window.history.replaceState(window.history.state, '', url.pathname + url.search);
    }
  }, []);

  // Deep-link support: /community?post=<postId>
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncFromUrl = async () => {
      const params = new URLSearchParams(window.location.search);
      const postId = params.get('post');
      if (postId) {
        const loaded = await loadPostById(postId);
        if (loaded) {
          setSelectedPostState(loaded);
        }
      }
    };
    void syncFromUrl();
    window.addEventListener('popstate', syncFromUrl);
    return () => window.removeEventListener('popstate', syncFromUrl);
  }, [loadPostById]);

  // Keep selectedPost synced when posts list updates (e.g. likes/edits)
  React.useEffect(() => {
    if (!selectedPost?.id) return;
    const updated = posts.find((p) => p.id === selectedPost.id);
    if (updated) {
      setSelectedPostState(updated);
    }
  }, [posts, selectedPost?.id]);
  
  // Reporting state
  const [reportingTarget, setReportingTarget] = useState<{
    targetType: 'post' | 'comment';
    targetId: string;
    postId: string;
    targetTitle?: string;
  } | null>(null);

  const suggestedPlants = userPlants.map(p => ({
    name: p.name,
    scientificName: p.scientificName
  }));

  const handleOpenReportModal = (
    targetType: 'post' | 'comment',
    targetId: string,
    title?: string
  ) => {
    setReportingTarget({
      targetType,
      targetId,
      postId: selectedPost?.id || targetId,
      targetTitle: title
    });
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Forum Header Banner */}
      <div className="relative rounded-3xl overflow-hidden bg-gradient-to-r from-[var(--surface)] via-[var(--surface-muted)] to-[var(--primary-soft)]/45 border border-[var(--primary)]/25 p-6 sm:p-8 shadow-2xl">
        <div className="absolute top-0 right-0 w-96 h-96 bg-[var(--primary-soft)]/65 rounded-full blur-3xl pointer-events-none" />
        
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--primary-soft)]/65 border border-[var(--primary)]/25 text-[var(--primary)] text-xs font-semibold uppercase tracking-wider">
              <Leaf className="w-3.5 h-3.5" />
              Folicue Community Sanctuary
            </div>
            <h1 className="text-2xl sm:text-4xl font-extrabold text-[var(--text-primary)] tracking-tight">
              Gardening Forum & Knowledge Exchange
            </h1>
            <p className="text-xs sm:text-sm text-[#425449] leading-relaxed">
              Ask plant questions, share photos of your garden oasis, exchange verified botanical tips, and connect with passionate growers worldwide.
            </p>
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-2.5 flex-wrap shrink-0">
            <button
              onClick={() => setIsGuidelinesOpen(true)}
              className="px-4 py-2.5 rounded-xl bg-[var(--surface)] hover:bg-[var(--primary-soft)]/60 text-[#425449] hover:text-[var(--primary)] border border-[var(--border)] text-xs font-semibold transition-all inline-flex items-center gap-1.5"
            >
              <ShieldCheck className="w-4 h-4 text-[var(--primary)]" />
              Guidelines
            </button>

            {isUserMod && (
              <button
                onClick={() => {
                  loadReports();
                  setIsModPanelOpen(true);
                }}
                className="relative px-4 py-2.5 rounded-xl bg-[var(--warning-bg)] hover:bg-amber-500/30 text-amber-700 border border-amber-300/80 text-xs font-bold transition-all inline-flex items-center gap-1.5 shadow-[0_0_15px_rgba(245,158,11,0.2)]"
              >
                <ShieldAlert className="w-4 h-4" />
                Moderation Queue
                {pendingReports.length > 0 && (
                  <span className="w-5 h-5 rounded-full bg-amber-500 text-[var(--text-primary)] text-[10px] font-black flex items-center justify-center">
                    {pendingReports.length}
                  </span>
                )}
              </button>
            )}

            <button
              onClick={() => setIsCreateModalOpen(true)}
              className="px-5 py-2.5 rounded-xl bg-[var(--primary)] hover:bg-[#213712] text-[var(--surface)] font-bold text-xs sm:text-sm transition-all shadow-[var(--shadow)] inline-flex items-center gap-2"
            >
              <MessageSquarePlus className="w-4 h-4" />
              New Discussion / Question
            </button>
          </div>
        </div>
      </div>

      {/* Navigation & Filter Bar */}
      <div className="space-y-4">
        {/* Category Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
          {CATEGORY_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeCategory === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveCategory(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all border ${
                  isActive
                    ? 'bg-[var(--primary)] text-[var(--surface)] border-[var(--primary)]/25 shadow-[var(--shadow)]'
                    : 'bg-[var(--surface)] hover:bg-[var(--primary-soft)]/60 text-[#425449] border-[var(--border)] hover:border-[var(--primary)]/40'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-[var(--text-primary)]' : 'text-[var(--primary)]'}`} />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Search & Sort Controls */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-[var(--surface)] p-3 rounded-2xl border border-[var(--border)]">
          {/* Search bar */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#5A6D57] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search discussions, plant species, disease diagnosis, or author..."
              className="w-full bg-[var(--surface)] border border-[var(--border)] rounded-xl pl-9 pr-4 py-2 text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:border-[var(--primary)] transition-colors"
            />
          </div>

          {/* Sort selector */}
          <div className="flex items-center gap-1.5 overflow-x-auto">
            <span className="text-xs text-[#5A6D57] font-medium px-1 flex items-center gap-1">
              <Filter className="w-3.5 h-3.5 text-[var(--primary)]" />
              Sort:
            </span>

            {[
              { id: 'trending', label: 'Trending', icon: Flame },
              { id: 'newest', label: 'Newest', icon: Clock },
              { id: 'unanswered', label: 'Unanswered', icon: HelpCircle },
              { id: 'solved', label: 'Solved', icon: CheckCircle2 },
              { id: 'my-posts', label: 'My Posts', icon: UserCheck }
            ].map((s) => {
              const Icon = s.icon;
              const isSelected = sortBy === s.id;
              return (
                <button
                  key={s.id}
                  onClick={() => setSortBy(s.id as ForumSortOption)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition-all whitespace-nowrap ${
                    isSelected
                      ? 'bg-[var(--surface-muted)] text-[var(--primary)] border border-[var(--primary)]/25'
                      : 'text-[#5A6D57] hover:text-[var(--text-primary)] hover:bg-[var(--surface-muted)]'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  {s.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Posts Grid / Feed */}
      {isLoading ? (
        <div className="py-20 text-center space-y-3">
          <Loader2 className="w-8 h-8 text-[var(--primary)] animate-spin mx-auto" />
          <p className="text-sm text-[#5A6D57]">Loading botanical discussions...</p>
        </div>
      ) : posts.length === 0 ? (
        <EmptyState
          variant="card"
          icon={Leaf}
          badge="Community Forum"
          title={searchQuery ? "No discussions match your query" : "No discussions found"}
          description={
            searchQuery
              ? `No topics matched "${searchQuery}". Try changing search keywords or clearing active filters.`
              : 'Be the first to share your botanical experience, ask a diagnosis question, or post a garden showcase!'
          }
          action={{
            label: "Start First Discussion",
            onClick: () => setIsCreateModalOpen(true),
            icon: MessageSquarePlus
          }}
          secondaryAction={
            searchQuery
              ? {
                  label: "Clear Search",
                  onClick: () => setSearchQuery(''),
                }
              : undefined
          }
        />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                hasLiked={post.id ? likedPostIds.has(post.id) : false}
                onToggleLike={handleToggleLike}
                onSelectPost={setSelectedPost}
                onOpenReportModal={handleOpenReportModal}
              />
            ))}
          </div>

          {hasMore && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={loadMorePosts}
                disabled={isLoadingMore}
                className="px-6 py-2.5 rounded-xl bg-[var(--surface)] hover:bg-[var(--primary-soft)]/60 text-[var(--primary)] border border-[var(--border)] text-xs font-bold transition-all inline-flex items-center gap-2 disabled:opacity-50"
              >
                {isLoadingMore ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Loading more discussions...
                  </>
                ) : (
                  'Load More Discussions'
                )}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Create Post Modal */}
      <CreatePostModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSubmit={handleCreatePost}
        suggestedPlants={suggestedPlants}
      />

      {/* Full Post Detail View Modal */}
      <PostDetailModal
        post={selectedPost}
        isOpen={!!selectedPost}
        onClose={() => setSelectedPost(null)}
        hasLiked={selectedPost?.id ? likedPostIds.has(selectedPost.id) : false}
        onToggleLike={handleToggleLike}
        onUpdatePost={handleUpdatePost}
        onTogglePin={handleTogglePin}
        onToggleSolve={handleToggleSolve}
        onHidePost={handleHidePost}
        onDeletePost={handleDeletePost}
        onOpenReportModal={handleOpenReportModal}
        onOpenAuthModal={onOpenAuthModal}
      />

      {/* Guidelines Modal */}
      <CommunityGuidelinesModal
        isOpen={isGuidelinesOpen}
        onClose={() => setIsGuidelinesOpen(false)}
      />

      {/* Report Modal */}
      {reportingTarget && (
        <ReportModal
          isOpen={!!reportingTarget}
          onClose={() => setReportingTarget(null)}
          targetType={reportingTarget.targetType}
          targetId={reportingTarget.targetId}
          postId={reportingTarget.postId}
          targetTitle={reportingTarget.targetTitle}
          onSubmitReport={handleReportPost}
        />
      )}

      {/* Moderation Command Panel */}
      {isUserMod && (
        <ModerationPanel
          isOpen={isModPanelOpen}
          onClose={() => setIsModPanelOpen(false)}
          reports={pendingReports}
          isLoading={isLoadingReports}
          onActionReport={handleActionReport}
          onHidePost={handleHidePost}
          onDeletePost={handleDeletePost}
          onRefresh={loadReports}
          onViewPost={(postId) => {
            const match = posts.find(p => p.id === postId);
            if (match) setSelectedPost(match);
          }}
        />
      )}
    </div>
  );
};
