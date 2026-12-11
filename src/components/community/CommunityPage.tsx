import React, { useState, useEffect, useCallback } from 'react';
import { MotionConfig } from 'motion/react';
import { CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useForum } from '../../hooks/useForum';
import { useCommunityTips } from '../../hooks/useCommunityTips';
import { fetchTipById, type CommunityTip } from '../../services/communityTips';
import type { ForumPost } from '../../types/forum';
import type { DashboardPlant } from '../../types/botanical';
import { CommunityHeader } from './CommunityHeader';
import { CommunityNavigation, type CommunitySection } from './CommunityNavigation';
import { DiscussionFilters } from './DiscussionFilters';
import { DiscussionFeed } from './DiscussionFeed';
import { DiscussionComposer } from './DiscussionComposer';
import { DiscussionDetail } from './DiscussionDetail';
import { TipsFeed } from './TipsFeed';
import { TipComposer } from './TipComposer';
import { TipDetail } from './TipDetail';
import { CommunitySidebar } from './CommunitySidebar';
import { CommunityModeration } from './CommunityModeration';
import { CommunityGuidelinesModal } from '../forum/CommunityGuidelinesModal';
import { ReportModal } from '../forum/ReportModal';

interface CommunityPageProps {
  userPlants?: DashboardPlant[];
  onOpenAuthModal?: () => void;
}

function getInitialSectionFromUrl(): CommunitySection {
  if (typeof window === 'undefined') return 'discussions';
  const params = new URLSearchParams(window.location.search);
  return params.get('tab') === 'tips' ? 'tips' : 'discussions';
}

export const CommunityPage: React.FC<CommunityPageProps> = ({
  userPlants = [],
  onOpenAuthModal,
}) => {
  const { user, isEmailVerified } = useAuth();
  const [activeSection, setActiveSectionState] = useState<CommunitySection>(() =>
    getInitialSectionFromUrl()
  );

  // Discussions state
  const {
    posts,
    isLoading: isPostsLoading,
    isLoadingMore: isPostsLoadingMore,
    hasMore: hasMorePosts,
    loadMorePosts,
    refreshFeed,
    loadPostById,
    actionError,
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
    handleHidePost,
    handleReportPost,
    handleActionReport,
    loadReports,
  } = useForum();

  // Tips state
  const [tipCategory, setTipCategory] = useState('All');
  const [tipCuratedOnly, setTipCuratedOnly] = useState(false);
  const [tipSearchQuery, setTipSearchQuery] = useState('');
  const {
    tips,
    isLoading: isTipsLoading,
    isLoadingMore: isTipsLoadingMore,
    hasMore: hasMoreTips,
    loadMoreTips,
    voteError,
    setVoteError,
    handleAddTip,
    handleUpdateTip,
    handleDeleteTip,
    handleCurateTip,
    handleVote,
  } = useCommunityTips(tipCategory, {
    curatedOnly: tipCuratedOnly,
    searchQuery: tipSearchQuery,
  });

  // Modals & Deep Links
  const [isPostComposerOpen, setIsPostComposerOpen] = useState(false);
  const [selectedPost, setSelectedPostState] = useState<ForumPost | null>(null);
  const [isTipComposerOpen, setIsTipComposerOpen] = useState(false);
  const [editingTip, setEditingTip] = useState<CommunityTip | null>(null);
  const [selectedTip, setSelectedTipState] = useState<CommunityTip | null>(null);
  const [isGuidelinesOpen, setIsGuidelinesOpen] = useState(false);
  const [isModerationOpen, setIsModerationOpen] = useState(false);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  const [reportingTarget, setReportingTarget] = useState<{
    targetType: 'post' | 'comment';
    targetId: string;
    postId: string;
    targetTitle?: string;
  } | null>(null);

  const showSuccess = (msg: string) => {
    setSuccessBanner(msg);
    setTimeout(() => setSuccessBanner(null), 4000);
  };

  const setActiveSection = useCallback((section: CommunitySection) => {
    setActiveSectionState(section);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (section === 'tips') {
        url.searchParams.set('tab', 'tips');
        url.searchParams.delete('post');
      } else {
        url.searchParams.delete('tab');
        url.searchParams.delete('tip');
      }
      window.history.replaceState(window.history.state, '', url.pathname + url.search);
    }
  }, []);

  const setSelectedPost = useCallback((post: ForumPost | null) => {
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

  const setSelectedTip = useCallback((tip: CommunityTip | null) => {
    setSelectedTipState(tip);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (tip?.id) {
        url.searchParams.set('tab', 'tips');
        url.searchParams.set('tip', tip.id);
      } else {
        url.searchParams.delete('tip');
      }
      window.history.replaceState(window.history.state, '', url.pathname + url.search);
    }
  }, []);

  // Deep-link sync on load and popstate
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncFromUrl = async () => {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get('tab');
      const postId = params.get('post');
      const tipId = params.get('tip');

      if (tabParam === 'tips' || tipId) {
        setActiveSectionState('tips');
      } else {
        setActiveSectionState('discussions');
      }

      if (postId) {
        const loaded = await loadPostById(postId);
        if (loaded) setSelectedPostState(loaded);
      }
      if (tipId) {
        const existingTip = tips.find((t) => t.id === tipId);
        if (existingTip) {
          setSelectedTipState(existingTip);
        } else {
          try {
            const loadedTip = await fetchTipById(tipId);
            setSelectedTipState(loadedTip);
          } catch {
            // Unavailable tip
          }
        }
      }
    };
    void syncFromUrl();
    window.addEventListener('popstate', syncFromUrl);
    return () => window.removeEventListener('popstate', syncFromUrl);
  }, [loadPostById]);

  // Keep selectedPost / selectedTip synchronized with list updates
  useEffect(() => {
    if (selectedPost?.id) {
      const updated = posts.find((p) => p.id === selectedPost.id);
      if (updated) setSelectedPostState(updated);
    }
  }, [posts, selectedPost?.id]);

  useEffect(() => {
    if (selectedTip?.id) {
      const updated = tips.find((t) => t.id === selectedTip.id);
      if (updated) setSelectedTipState(updated);
    }
  }, [tips, selectedTip?.id]);

  const requireVerifiedAction = (action: () => void) => {
    if (!user || !isEmailVerified) {
      onOpenAuthModal?.();
      return;
    }
    action();
  };

  const suggestedPlants = userPlants.map((p) => ({
    name: p.name,
    scientificName: p.scientificName,
  }));

  return (
    <MotionConfig reducedMotion="user">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 space-y-5 overflow-x-hidden">
        <CommunityHeader
          activeSection={activeSection}
          isUserMod={isUserMod}
          pendingReportsCount={pendingReports.length}
          onOpenGuidelines={() => setIsGuidelinesOpen(true)}
          onOpenModeration={() => {
            void loadReports();
            setIsModerationOpen(true);
          }}
          onCreateAction={() =>
            requireVerifiedAction(() => {
              if (activeSection === 'discussions') {
                setIsPostComposerOpen(true);
              } else {
                setEditingTip(null);
                setIsTipComposerOpen(true);
              }
            })
          }
        />

        {successBanner && (
          <div
            role="status"
            className="p-3 rounded-xl bg-[var(--success-bg)] border border-emerald-300 text-emerald-900 text-xs font-semibold flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{successBanner}</span>
          </div>
        )}

        <div className="flex items-center justify-between gap-3 flex-wrap">
          <CommunityNavigation
            activeSection={activeSection}
            onSelectSection={setActiveSection}
          />
        </div>

        {/* Main 2-column responsive layout */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-6 items-start">
          <main className="min-w-0">
            {activeSection === 'discussions' ? (
              <div
                role="tabpanel"
                id="panel-discussions"
                aria-labelledby="tab-discussions"
                className="space-y-4"
              >
                <DiscussionFilters
                  activeCategory={activeCategory}
                  onSelectCategory={setActiveCategory}
                  sortBy={sortBy}
                  onSelectSort={setSortBy}
                  searchQuery={searchQuery}
                  onSearchChange={setSearchQuery}
                  isSearching={isPostsLoading && Boolean(searchQuery.trim())}
                />

                <DiscussionFeed
                  posts={posts}
                  isLoading={isPostsLoading}
                  isLoadingMore={isPostsLoadingMore}
                  hasMore={hasMorePosts}
                  error={actionError}
                  searchQuery={searchQuery}
                  hasActiveFilters={activeCategory !== 'all' || sortBy !== 'trending'}
                  likedPostIds={likedPostIds}
                  onLoadMore={() => void loadMorePosts()}
                  onRetry={() => void refreshFeed()}
                  onClearFilters={() => {
                    setSearchQuery('');
                    setActiveCategory('all');
                    setSortBy('trending');
                  }}
                  onCreatePost={() =>
                    requireVerifiedAction(() => setIsPostComposerOpen(true))
                  }
                  onToggleLike={(id) => void handleToggleLike(id)}
                  onSelectPost={setSelectedPost}
                  onOpenReport={(targetType, targetId, title) =>
                    requireVerifiedAction(() =>
                      setReportingTarget({
                        targetType,
                        targetId,
                        postId: selectedPost?.id || targetId,
                        targetTitle: title,
                      })
                    )
                  }
                />
              </div>
            ) : (
              <div
                role="tabpanel"
                id="panel-tips"
                aria-labelledby="tab-tips"
              >
                <TipsFeed
                  tips={tips}
                  isLoading={isTipsLoading}
                  isLoadingMore={isTipsLoadingMore}
                  hasMore={hasMoreTips}
                  activeCategory={tipCategory}
                  curatedOnly={tipCuratedOnly}
                  searchQuery={tipSearchQuery}
                  voteError={voteError}
                  currentUid={user?.uid}
                  isModerator={isUserMod}
                  onSelectCategory={setTipCategory}
                  onToggleCurated={() => setTipCuratedOnly((p) => !p)}
                  onSearchChange={setTipSearchQuery}
                  onClearVoteError={() => setVoteError(null)}
                  onLoadMore={() => void loadMoreTips()}
                  onSelectTip={setSelectedTip}
                  onVote={(tipId, type) => void handleVote(tipId, type)}
                  onEditTip={(tip) => {
                    setEditingTip(tip);
                    setIsTipComposerOpen(true);
                  }}
                  onDeleteTip={(tipId) =>
                    void handleDeleteTip(tipId).then(() => showSuccess('Tip deleted.'))
                  }
                  onCurateTip={(tipId, next) =>
                    void handleCurateTip(tipId, next).then(() =>
                      showSuccess(next ? 'Tip curated.' : 'Tip curation removed.')
                    )
                  }
                  onCreateTip={() =>
                    requireVerifiedAction(() => {
                      setEditingTip(null);
                      setIsTipComposerOpen(true);
                    })
                  }
                />
              </div>
            )}
          </main>

          <CommunitySidebar
            posts={posts}
            tips={tips}
            currentUid={user?.uid}
            onOpenGuidelines={() => setIsGuidelinesOpen(true)}
            onSelectTopic={(topic) => {
              setActiveSection('discussions');
              setSearchQuery(topic);
            }}
            onFilterMyPosts={() => {
              setActiveSection('discussions');
              setSortBy('my-posts');
            }}
            onSelectTip={(tip) => {
              setActiveSection('tips');
              setSelectedTip(tip);
            }}
          />
        </div>

        {/* Modals */}
        <DiscussionComposer
          isOpen={isPostComposerOpen}
          onClose={() => setIsPostComposerOpen(false)}
          suggestedPlants={suggestedPlants}
          onSubmit={async (data) => {
            const id = await handleCreatePost(data);
            showSuccess('Discussion published.');
            return id;
          }}
        />

        <DiscussionDetail
          post={selectedPost}
          isOpen={Boolean(selectedPost)}
          onClose={() => setSelectedPost(null)}
          hasLiked={selectedPost?.id ? likedPostIds.has(selectedPost.id) : false}
          onToggleLike={(id) => void handleToggleLike(id)}
          onUpdatePost={async (postId, data) => {
            await handleUpdatePost(postId, data);
            showSuccess('Discussion updated.');
          }}
          onTogglePin={async (postId, isPinned) => {
            await handleTogglePin(postId, isPinned);
            showSuccess(isPinned ? 'Discussion unpinned.' : 'Discussion pinned.');
          }}
          onHidePost={async (postId, status) => {
            await handleHidePost(postId, status);
            showSuccess(status === 'hidden' ? 'Discussion hidden.' : 'Discussion restored.');
          }}
          onDeletePost={async (postId) => {
            await handleDeletePost(postId);
            showSuccess('Discussion deleted.');
          }}
          onOpenReportModal={(targetType, targetId, title) =>
            requireVerifiedAction(() =>
              setReportingTarget({
                targetType,
                targetId,
                postId: selectedPost?.id || targetId,
                targetTitle: title,
              })
            )
          }
          onOpenAuthModal={onOpenAuthModal}
        />

        <TipComposer
          isOpen={isTipComposerOpen}
          editingTip={editingTip}
          onClose={() => {
            setIsTipComposerOpen(false);
            setEditingTip(null);
          }}
          onSubmit={async (data) => {
            if (editingTip) {
              await handleUpdateTip(editingTip.id, data);
              showSuccess('Tip updated.');
            } else {
              await handleAddTip(data);
              showSuccess('Tip published.');
            }
          }}
        />

        <TipDetail
          tip={selectedTip}
          isOpen={Boolean(selectedTip)}
          currentUid={user?.uid}
          isModerator={isUserMod}
          onClose={() => setSelectedTip(null)}
          onVote={(tipId, type) => void handleVote(tipId, type)}
          onEdit={(tip) => {
            setEditingTip(tip);
            setIsTipComposerOpen(true);
          }}
          onDelete={(tipId) =>
            void handleDeleteTip(tipId).then(() => showSuccess('Tip deleted.'))
          }
          onCurate={(tipId, next) =>
            void handleCurateTip(tipId, next).then(() =>
              showSuccess(next ? 'Tip curated.' : 'Tip curation removed.')
            )
          }
        />

        <CommunityGuidelinesModal
          isOpen={isGuidelinesOpen}
          onClose={() => setIsGuidelinesOpen(false)}
        />

        {reportingTarget && (
          <ReportModal
            isOpen={Boolean(reportingTarget)}
            onClose={() => setReportingTarget(null)}
            targetType={reportingTarget.targetType}
            targetId={reportingTarget.targetId}
            postId={reportingTarget.postId}
            targetTitle={reportingTarget.targetTitle}
            onSubmitReport={async (data) => {
              await handleReportPost(data);
              showSuccess('Report submitted for moderator review.');
            }}
          />
        )}

        {isUserMod && (
          <CommunityModeration
            isOpen={isModerationOpen}
            onClose={() => setIsModerationOpen(false)}
            reports={pendingReports}
            isLoading={isLoadingReports}
            onActionReport={async (reportId, action, modAction) => {
              await handleActionReport(reportId, action, modAction);
              void refreshFeed();
              showSuccess('Moderation report processed.');
            }}
            onRefresh={() => void loadReports()}
            onViewPost={(postId) => {
              void loadPostById(postId).then((loaded) => {
                if (loaded) {
                  setActiveSection('discussions');
                  setSelectedPost(loaded);
                }
              });
            }}
          />
        )}
      </div>
    </MotionConfig>
  );
};
