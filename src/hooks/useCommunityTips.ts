import { useState, useEffect, useCallback, useRef } from 'react';
import { voteOnTip, parseFirestoreError } from '../services/firebase';
import {
  CommunityTip,
  curateTip,
  deleteTip,
  fetchTipsPage,
  submitTip,
  updateTip,
} from '../services/communityTips';
import { useAuth } from './useAuth';

export function useCommunityTips(
  activeCategory: string,
  options: { curatedOnly?: boolean; searchQuery?: string } = {}
) {
  const [tips, setTips] = useState<CommunityTip[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [voteError, setVoteError] = useState<string | null>(null);
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const { user } = useAuth();
  const seqRef = useRef(0);

  const curatedOnly = Boolean(options.curatedOnly);
  const rawSearch = options.searchQuery || '';

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(rawSearch.trim()), 300);
    return () => clearTimeout(t);
  }, [rawSearch]);

  const fetchTips = useCallback(async () => {
    if (!user) {
      setTips([]);
      setHasMore(false);
      setNextCursor(null);
      setIsLoading(false);
      return;
    }

    const seq = ++seqRef.current;
    setIsLoading(true);
    try {
      const res = await fetchTipsPage({
        category: activeCategory,
        curatedOnly,
        q: debouncedSearch,
        limit: 20,
      });
      if (seq !== seqRef.current) return;
      setTips(res.tips || []);
      setNextCursor(res.nextCursor);
      setHasMore(res.hasMore);
    } catch (err) {
      console.error('Failed to fetch tips:', err);
    } finally {
      if (seq === seqRef.current) {
        setIsLoading(false);
      }
    }
  }, [user, activeCategory, curatedOnly, debouncedSearch]);

  useEffect(() => {
    void fetchTips();
  }, [fetchTips]);

  const loadMoreTips = useCallback(async () => {
    if (!user || !hasMore || !nextCursor || isLoadingMore) return;
    setIsLoadingMore(true);
    try {
      const res = await fetchTipsPage({
        category: activeCategory,
        curatedOnly,
        q: debouncedSearch,
        limit: 20,
        cursor: nextCursor,
      });
      setTips((prev) => {
        const seen = new Set(prev.map((t) => t.id));
        return [...prev, ...(res.tips || []).filter((t) => !seen.has(t.id))];
      });
      setNextCursor(res.nextCursor);
      setHasMore(res.hasMore);
    } catch (err) {
      console.error('Failed to load more tips:', err);
    } finally {
      setIsLoadingMore(false);
    }
  }, [user, hasMore, nextCursor, isLoadingMore, activeCategory, curatedOnly, debouncedSearch]);

  const handleAddTip = async (newTip: {
    title: string;
    tip: string;
    plantCategory: string;
    photoUrl?: string | null;
    photoStoragePath?: string | null;
  }) => {
    setIsSubmitting(true);
    try {
      await submitTip(newTip);
      await fetchTips();
    } catch (err) {
      console.error('Failed to submit tip:', err);
      throw err;
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateTip = async (
    tipId: string,
    updates: {
      title?: string;
      tip?: string;
      plantCategory?: string;
      photoUrl?: string | null;
      photoStoragePath?: string | null;
    }
  ) => {
    setIsSubmitting(true);
    try {
      await updateTip(tipId, updates);
      setTips((prev) =>
        prev.map((t) =>
          t.id === tipId ? { ...t, ...updates, updatedAt: new Date(), editedAt: new Date() } : t
        )
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteTip = async (tipId: string) => {
    await deleteTip(tipId);
    setTips((prev) => prev.filter((t) => t.id !== tipId));
  };

  const handleCurateTip = async (tipId: string, isCurated: boolean) => {
    const res = await curateTip(tipId, isCurated);
    setTips((prev) => prev.map((t) => (t.id === tipId ? { ...t, isCurated: res.isCurated } : t)));
  };

  const handleVote = async (tipId: string, type: 'up' | 'down') => {
    setVoteError(null);
    if (!user) {
      setVoteError('Please sign in to vote on community protocols.');
      return;
    }
    try {
      const result = await voteOnTip(tipId, type);
      setTips((prev) =>
        prev.map((t) =>
          t.id === tipId
            ? {
                ...t,
                upvotes: result.upvotes,
                downvotes: result.downvotes,
                userVote: result.userVote,
              }
            : t
        )
      );
    } catch (err: any) {
      const parsed = parseFirestoreError(err);
      setVoteError(err?.message || parsed.userMessage);
      console.error('Failed to vote:', err);
    }
  };

  return {
    tips,
    isLoading,
    isLoadingMore,
    isSubmitting,
    hasMore,
    loadMoreTips,
    voteError,
    setVoteError,
    handleAddTip,
    handleUpdateTip,
    handleDeleteTip,
    handleCurateTip,
    handleVote,
    refreshTips: fetchTips,
  };
}
