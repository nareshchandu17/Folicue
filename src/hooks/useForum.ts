import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { 
  ForumPost, 
  ForumCategory, 
  ForumReport,
  ReportReason
} from '../types/forum';
import { 
  fetchForumPostsPage,
  fetchForumPostById,
  createForumPost,
  updateForumPost,
  toggleLikePost, 
  getUserLikedPostIds,
  deleteForumPost,
  togglePinPost,
  hideForumPost,
  submitForumReport,
  getPendingReports,
  updateReportStatus
} from '../services/forum';
import { useAuth } from './useAuth';

export type ForumSortOption = 'trending' | 'newest' | 'unanswered' | 'solved' | 'my-posts';

export function useForum() {
  const { user, isModerator: isUserMod, userRole } = useAuth();
  const [posts, setPosts] = useState<ForumPost[]>([]);
  const [pinnedPosts, setPinnedPosts] = useState<ForumPost[]>([]);
  const [activeCategory, setActiveCategory] = useState<ForumCategory>('all');
  const [sortBy, setSortBy] = useState<ForumSortOption>('trending');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [likedPostIds, setLikedPostIds] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Moderation Queue state
  const [pendingReports, setPendingReports] = useState<ForumReport[]>([]);
  const [isLoadingReports, setIsLoadingReports] = useState(false);

  const requestSeqRef = useRef(0);

  // Debounce search query (300ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Load user likes
  const refreshUserLikes = useCallback(async () => {
    if (!user) {
      setLikedPostIds(new Set());
      return;
    }
    const ids = await getUserLikedPostIds();
    setLikedPostIds(ids);
  }, [user]);

  // Load pending moderation reports for mods
  const loadReports = useCallback(async () => {
    if (!isUserMod) {
      setPendingReports([]);
      return;
    }
    setIsLoadingReports(true);
    try {
      const reports = await getPendingReports();
      setPendingReports(reports);
    } catch (err) {
      console.warn('Could not fetch mod reports:', err);
    } finally {
      setIsLoadingReports(false);
    }
  }, [isUserMod]);

  useEffect(() => {
    refreshUserLikes();
    if (isUserMod) {
      loadReports();
    } else {
      setPendingReports([]);
    }
  }, [user, refreshUserLikes, isUserMod, loadReports]);

  // Load initial page whenever filters, sort, debounced search, or user change
  const refreshFeed = useCallback(async () => {
    if (!user) {
      setPosts([]);
      setPinnedPosts([]);
      setNextCursor(null);
      setHasMore(false);
      setIsLoading(false);
      return;
    }

    const reqId = ++requestSeqRef.current;
    setIsLoading(true);
    setActionError(null);
    try {
      const res = await fetchForumPostsPage({
        sort: sortBy,
        category: activeCategory,
        q: debouncedQuery,
        limit: 20,
      });
      if (reqId !== requestSeqRef.current) return;

      setPinnedPosts(res.pinnedPosts || []);
      setPosts(res.posts || []);
      setNextCursor(res.nextCursor);
      setHasMore(res.hasMore);

      const liked = new Set<string>(likedPostIds);
      [...(res.pinnedPosts || []), ...(res.posts || [])].forEach((p) => {
        if (p.id && p.hasLiked) liked.add(p.id);
      });
      setLikedPostIds(liked);
    } catch (err: any) {
      if (reqId !== requestSeqRef.current) return;
      setActionError(err.message || 'Failed to load discussions.');
    } finally {
      if (reqId === requestSeqRef.current) {
        setIsLoading(false);
      }
    }
  }, [user, sortBy, activeCategory, debouncedQuery]);

  useEffect(() => {
    void refreshFeed();
  }, [refreshFeed]);

  const loadMorePosts = useCallback(async () => {
    if (!user || !hasMore || !nextCursor || isLoadingMore) return;
    setIsLoadingMore(true);
    try {
      const res = await fetchForumPostsPage({
        sort: sortBy,
        category: activeCategory,
        q: debouncedQuery,
        limit: 20,
        cursor: nextCursor,
      });
      setPosts((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        const nextItems = (res.posts || []).filter((p) => p.id && !seen.has(p.id));
        return [...prev, ...nextItems];
      });
      setNextCursor(res.nextCursor);
      setHasMore(res.hasMore);
    } catch (err: any) {
      setActionError(err.message || 'Failed to load more discussions.');
    } finally {
      setIsLoadingMore(false);
    }
  }, [user, hasMore, nextCursor, isLoadingMore, sortBy, activeCategory, debouncedQuery]);

  const loadPostById = useCallback(async (postId: string): Promise<ForumPost | null> => {
    const existing = [...pinnedPosts, ...posts].find((p) => p.id === postId);
    if (existing) return existing;
    try {
      return await fetchForumPostById(postId);
    } catch {
      return null;
    }
  }, [pinnedPosts, posts]);

  // Add new post
  const handleCreatePost = async (data: {
    title: string;
    content: string;
    category: 'question' | 'showcase' | 'tip' | 'discussion' | 'identification';
    photoUrl?: string | null;
    photoStoragePath?: string | null;
    plantTag?: string | null;
  }) => {
    setIsSubmitting(true);
    setActionError(null);
    try {
      const postId = await createForumPost(data);
      const optimisticPost: ForumPost = {
        id: postId,
        userId: user?.uid || 'guest',
        userName: user?.displayName || user?.email?.split('@')[0] || 'Botanist',
        userAvatar: user?.photoURL || undefined,
        authorRole: userRole,
        title: data.title,
        content: data.content,
        category: data.category,
        photoUrl: data.photoUrl,
        photoStoragePath: data.photoStoragePath,
        plantTag: data.plantTag,
        likesCount: 0,
        commentsCount: 0,
        isPinned: false,
        isSolved: false,
        status: 'active',
        flagCount: 0,
        createdAt: new Date(),
        updatedAt: new Date()
      };
      setPosts(prev => [optimisticPost, ...prev.filter(p => p.id !== postId)]);
      return postId;
    } catch (err: any) {
      setActionError(err.message || 'Failed to create post');
      throw err;
    } finally {
      setIsSubmitting(false);
    }
  };

  // Edit post
  const handleUpdatePost = async (
    postId: string,
    data: {
      title?: string;
      content?: string;
      category?: 'question' | 'showcase' | 'tip' | 'discussion' | 'identification';
      photoUrl?: string | null;
      photoStoragePath?: string | null;
      plantTag?: string | null;
    }
  ) => {
    setActionError(null);
    await updateForumPost(postId, data);
    const patch = (p: ForumPost) =>
      p.id === postId
        ? {
            ...p,
            ...data,
            updatedAt: new Date(),
            editedAt: new Date(),
          }
        : p;
    setPosts((prev) => prev.map(patch));
    setPinnedPosts((prev) => prev.map(patch));
  };

  // Transaction-safe Upvote/Like toggle
  const handleToggleLike = async (postId: string) => {
    if (!user) {
      setActionError('Please sign in to upvote botanical discussions.');
      return;
    }
    setActionError(null);
    const hasLiked = likedPostIds.has(postId);

    setLikedPostIds(prev => {
      const next = new Set(prev);
      if (hasLiked) next.delete(postId);
      else next.add(postId);
      return next;
    });

    const applyLikes = (delta: number) => (p: ForumPost) =>
      p.id === postId ? { ...p, likesCount: Math.max(0, (p.likesCount || 0) + delta) } : p;

    setPosts(prev => prev.map(applyLikes(hasLiked ? -1 : 1)));
    setPinnedPosts(prev => prev.map(applyLikes(hasLiked ? -1 : 1)));

    try {
      const result = await toggleLikePost(postId, hasLiked);
      setLikedPostIds(prev => {
        const next = new Set(prev);
        if (result.liked) next.add(postId);
        else next.delete(postId);
        return next;
      });
      const setLikes = (p: ForumPost) => (p.id === postId ? { ...p, likesCount: result.likesCount } : p);
      setPosts(prev => prev.map(setLikes));
      setPinnedPosts(prev => prev.map(setLikes));
    } catch (err: any) {
      setActionError(err.message || 'Failed to update like.');
      await refreshUserLikes();
    }
  };

  const handleDeletePost = async (postId: string) => {
    setActionError(null);
    try {
      await deleteForumPost(postId);
      setPosts(prev => prev.filter(p => p.id !== postId));
      setPinnedPosts(prev => prev.filter(p => p.id !== postId));
    } catch (err: any) {
      setActionError(err.message || 'Failed to delete post.');
      throw err;
    }
  };

  const handleTogglePin = async (postId: string, currentPinned: boolean) => {
    setActionError(null);
    try {
      const res = await togglePinPost(postId, currentPinned);
      setPosts(prev => prev.map(p => p.id === postId ? { ...p, isPinned: res.isPinned } : p));
      setPinnedPosts(prev => prev.map(p => p.id === postId ? { ...p, isPinned: res.isPinned } : p));
      void refreshFeed();
    } catch (err: any) {
      setActionError(err.message || 'Failed to update pin status.');
      throw err;
    }
  };

  const handleToggleSolve = async (_postId: string, _currentSolved: boolean) => {
    setActionError('Mark a specific response as the Accepted Solution inside the discussion.');
  };

  const handleHidePost = async (postId: string, status: 'active' | 'hidden') => {
    setActionError(null);
    try {
      const res = await hideForumPost(postId, status);
      const patch = (p: ForumPost) => (p.id === postId ? { ...p, status: res.status } : p);
      setPosts(prev => prev.map(patch));
      setPinnedPosts(prev => prev.map(patch));
    } catch (err: any) {
      setActionError(err.message || 'Failed to update post visibility.');
      throw err;
    }
  };

  const handleReportPost = async (data: {
    targetType: 'post' | 'comment';
    targetId: string;
    postId: string;
    targetTitle?: string;
    targetContentSnippet?: string;
    reason: ReportReason;
    details?: string;
  }) => {
    await submitForumReport(data);
  };

  const handleActionReport = async (
    reportId: string,
    action: 'reviewed' | 'dismissed' | 'actioned',
    moderationAction: 'none' | 'hide' | 'delete' = 'none'
  ) => {
    await updateReportStatus(reportId, action, moderationAction);
    setPendingReports(prev => prev.filter(r => r.id !== reportId));
  };

  // Combine bounded pinned posts (deduplicated) + paginated feed posts
  const combinedPosts = useMemo(() => {
    const pinnedIds = new Set(pinnedPosts.map((p) => p.id));
    const regular = posts.filter((p) => !pinnedIds.has(p.id));
    const merged = [...pinnedPosts, ...regular];

    return merged.filter((post) => {
      if (post.status === 'deleted') return false;
      if (post.status === 'hidden' && !isUserMod && post.userId !== user?.uid) {
        return false;
      }
      return true;
    });
  }, [pinnedPosts, posts, isUserMod, user?.uid]);

  return {
    posts: combinedPosts,
    rawPosts: posts,
    isLoading,
    isLoadingMore,
    hasMore,
    loadMorePosts,
    refreshFeed,
    loadPostById,
    isSubmitting,
    actionError,
    setActionError,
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
  };
}
