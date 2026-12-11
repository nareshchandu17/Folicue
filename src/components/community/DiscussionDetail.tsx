import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  ThumbsUp,
  Pin,
  Share2,
  Flag,
  Trash2,
  EyeOff,
  Tag,
  ChevronDown,
  Pencil,
  CheckCircle2,
  Maximize2,
} from 'lucide-react';
import type { ForumPost, ForumComment } from '../../types/forum';
import {
  fetchPostCommentsPage,
  addForumComment,
  updateForumComment,
  toggleMarkSolution,
  deleteForumComment,
} from '../../services/forum';
import { useAuth } from '../../hooks/useAuth';
import { MemberAvatar, RoleBadge } from './MemberAvatar';
import { CommentList } from './CommentList';
import { CommentComposer } from './CommentComposer';

interface DiscussionDetailProps {
  post: ForumPost | null;
  isOpen: boolean;
  onClose: () => void;
  hasLiked: boolean;
  onToggleLike: (postId: string) => void;
  onUpdatePost: (
    postId: string,
    data: { title?: string; content?: string; plantTag?: string | null }
  ) => Promise<void>;
  onTogglePin: (postId: string, isPinned: boolean) => Promise<void>;
  onHidePost: (postId: string, status: 'active' | 'hidden') => Promise<void>;
  onDeletePost: (postId: string) => Promise<void>;
  onOpenReportModal: (targetType: 'post' | 'comment', targetId: string, title?: string) => void;
  onOpenAuthModal?: () => void;
}

function parseTimestamp(dateObj: any): Date | null {
  if (!dateObj) return null;
  if (typeof dateObj.toDate === 'function') return dateObj.toDate();
  if (dateObj instanceof Date) return dateObj;
  if (typeof dateObj._seconds === 'number') return new Date(dateObj._seconds * 1000);
  if (typeof dateObj.seconds === 'number') return new Date(dateObj.seconds * 1000);
  const d = new Date(dateObj);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatDate(dateObj: any): string {
  const d = parseTimestamp(dateObj);
  if (!d) return 'Just now';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export const DiscussionDetail: React.FC<DiscussionDetailProps> = ({
  post,
  isOpen,
  onClose,
  hasLiked,
  onToggleLike,
  onUpdatePost,
  onTogglePin,
  onHidePost,
  onDeletePost,
  onOpenReportModal,
  onOpenAuthModal,
}) => {
  const { user, isModerator: isMod } = useAuth();
  const [comments, setComments] = useState<ForumComment[]>([]);
  const [commentsCursor, setCommentsCursor] = useState<string | null>(null);
  const [commentsHasMore, setCommentsHasMore] = useState(false);
  const [isLoadingComments, setIsLoadingComments] = useState(false);
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [isPhotoZoomed, setIsPhotoZoomed] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showManageMenu, setShowManageMenu] = useState(false);

  // Edit post state
  const [isEditingPost, setIsEditingPost] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [editPlantTag, setEditPlantTag] = useState('');
  const [isSavingPost, setIsSavingPost] = useState(false);
  const [localSolved, setLocalSolved] = useState<boolean | undefined>(undefined);

  const isAuthor = Boolean(user?.uid && post?.userId === user.uid);

  const loadComments = useCallback(async (postId: string) => {
    setIsLoadingComments(true);
    try {
      const res = await fetchPostCommentsPage(postId, { limit: 20 });
      setComments(res.comments || []);
      setCommentsCursor(res.nextCursor);
      setCommentsHasMore(res.hasMore);
    } catch {
      setComments([]);
    } finally {
      setIsLoadingComments(false);
    }
  }, []);

  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;
  const isPhotoZoomedRef = React.useRef(isPhotoZoomed);
  isPhotoZoomedRef.current = isPhotoZoomed;

  useEffect(() => {
    if (!isOpen || !post?.id) return;
    setLocalSolved(undefined);
    setIsEditingPost(false);
    setShowManageMenu(false);
    setDetailError(null);
    void loadComments(post.id);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isPhotoZoomedRef.current) setIsPhotoZoomed(false);
        else onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, post?.id, loadComments]);

  if (!isOpen || !post) return null;

  const effectiveSolved = localSolved !== undefined ? localSolved : Boolean(post.isSolved);
  const displayedCommentCount = Math.max(comments.length, post.commentsCount || 0);

  const handleLoadOlder = async () => {
    if (!post.id || !commentsHasMore || !commentsCursor || isLoadingOlder) return;
    setIsLoadingOlder(true);
    try {
      const res = await fetchPostCommentsPage(post.id, { limit: 20, cursor: commentsCursor });
      setComments((prev) => {
        const seen = new Set(prev.map((c) => c.id));
        return [...(res.comments || []).filter((c) => c.id && !seen.has(c.id)), ...prev];
      });
      setCommentsCursor(res.nextCursor);
      setCommentsHasMore(res.hasMore);
    } finally {
      setIsLoadingOlder(false);
    }
  };

  const handleAddComment = async (
    content: string,
    photoUrl?: string | null,
    photoStoragePath?: string | null
  ) => {
    if (!post.id || !user) return;
    const commentId = await addForumComment(post.id, content, photoUrl, photoStoragePath);
    const created: ForumComment = {
      id: commentId,
      postId: post.id,
      userId: user.uid,
      userName: user.displayName || user.email?.split('@')[0] || 'Botanist',
      userAvatar: user.photoURL || undefined,
      content,
      photoUrl,
      photoStoragePath,
      isSolution: false,
      likesCount: 0,
      status: 'active',
      createdAt: new Date(),
    };
    setComments((prev) => [...prev, created]);
  };

  const handleEditComment = async (commentId: string, newContent: string) => {
    if (!post.id) return;
    await updateForumComment(post.id, commentId, { content: newContent });
    setComments((prev) =>
      prev.map((c) => (c.id === commentId ? { ...c, content: newContent, editedAt: new Date() } : c))
    );
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!post.id || !confirm('Delete this response?')) return;
    setDetailError(null);
    try {
      await deleteForumComment(post.id, commentId);
      setComments((prev) => prev.filter((c) => c.id !== commentId));
    } catch (err: any) {
      setDetailError(err?.message || 'Could not delete response.');
    }
  };

  const handleMarkSolution = async (comment: ForumComment) => {
    if (!post.id || !comment.id) return;
    setDetailError(null);
    try {
      const res = await toggleMarkSolution(post.id, comment.id, Boolean(comment.isSolution));
      setComments((prev) =>
        prev.map((c) => ({ ...c, isSolution: c.id === comment.id ? res.isSolution : false }))
      );
      setLocalSolved(res.isSolution);
    } catch (err: any) {
      setDetailError(err?.message || 'Could not update accepted solution.');
    }
  };

  const handleSaveEditPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!post.id || isSavingPost) return;
    setDetailError(null);
    setIsSavingPost(true);
    try {
      await onUpdatePost(post.id, {
        title: editTitle.trim(),
        content: editContent.trim(),
        plantTag: editPlantTag.trim() || null,
      });
      setIsEditingPost(false);
    } catch (err: any) {
      setDetailError(err?.message || 'Failed to save discussion changes.');
    } finally {
      setIsSavingPost(false);
    }
  };

  const handleShare = () => {
    const shareUrl = post.id
      ? `${window.location.origin}/community?post=${encodeURIComponent(post.id)}`
      : window.location.href;
    navigator.clipboard?.writeText(shareUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-[#202B26]/55 backdrop-blur-xs">
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="detail-post-title"
          initial={{ opacity: 0, scale: 0.97, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.97, y: 8 }}
          className="w-full max-w-3xl bg-[var(--surface-muted)] border border-[var(--border)] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border)] bg-[var(--surface)]">
            <div className="flex items-center gap-3 min-w-0">
              <MemberAvatar name={post.userName} avatarUrl={post.userAvatar} role={post.authorRole} size="md" />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-sm font-bold text-[var(--text-primary)] truncate">{post.userName}</span>
                  <RoleBadge role={post.authorRole} />
                  <span className="text-xs text-[#5A6D57]">
                    • {formatDate(post.createdAt)}
                    {post.editedAt ? ' (edited)' : ''}
                  </span>
                </div>
                <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                  <span className="px-2 py-0.5 rounded-full bg-[var(--surface-muted)] border border-[var(--border)] text-[10px] font-semibold text-[#425449] capitalize">
                    {post.category}
                  </span>
                  {post.isPinned && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-800">
                      <Pin className="w-3 h-3" aria-hidden="true" /> Pinned
                    </span>
                  )}
                  {effectiveSolved && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-900 bg-[var(--success-bg)] px-2 py-0.5 rounded-full">
                      <CheckCircle2 className="w-3 h-3" aria-hidden="true" /> Solved
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {(isMod || isAuthor) && (
                <div className="relative">
                  <button
                    type="button"
                    aria-expanded={showManageMenu}
                    onClick={() => setShowManageMenu((p) => !p)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#425449] hover:bg-[var(--surface-muted)]"
                  >
                    <span>Manage</span>
                    <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  {showManageMenu && (
                    <div className="absolute right-0 top-full mt-1 w-44 rounded-xl bg-[var(--surface)] border border-[var(--border)] shadow-xl py-1 z-30 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setEditTitle(post.title);
                          setEditContent(post.content);
                          setEditPlantTag(post.plantTag || '');
                          setIsEditingPost(true);
                          setShowManageMenu(false);
                        }}
                        className="w-full px-3 py-2 text-left hover:bg-[var(--surface-muted)] text-[var(--text-primary)] flex items-center gap-2"
                      >
                        <Pencil className="w-3.5 h-3.5 text-[var(--primary)]" aria-hidden="true" />
                        <span>Edit Discussion</span>
                      </button>

                      {isMod && (
                        <button
                          type="button"
                          onClick={() => {
                            void onTogglePin(post.id!, Boolean(post.isPinned));
                            setShowManageMenu(false);
                          }}
                          className="w-full px-3 py-2 text-left hover:bg-[var(--surface-muted)] text-[var(--text-primary)] flex items-center gap-2"
                        >
                          <Pin className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
                          <span>{post.isPinned ? 'Unpin Discussion' : 'Pin to Top'}</span>
                        </button>
                      )}

                      {isMod && (
                        <button
                          type="button"
                          onClick={() => {
                            void onHidePost(post.id!, post.status === 'hidden' ? 'active' : 'hidden');
                            setShowManageMenu(false);
                          }}
                          className="w-full px-3 py-2 text-left hover:bg-[var(--surface-muted)] text-[var(--text-primary)] flex items-center gap-2"
                        >
                          <EyeOff className="w-3.5 h-3.5 text-[#5A6D57]" aria-hidden="true" />
                          <span>{post.status === 'hidden' ? 'Restore Post' : 'Hide Post'}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          if (confirm('Delete this discussion?')) {
                            void onDeletePost(post.id!).then(() => onClose());
                          }
                        }}
                        className="w-full px-3 py-2 text-left hover:bg-rose-50 text-rose-700 flex items-center gap-2 border-t border-[var(--border)]"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Delete Post</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={onClose}
                aria-label="Close discussion"
                className="p-2 rounded-lg text-[#5A6D57] hover:text-[var(--text-primary)] hover:bg-[var(--surface-muted)]"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {detailError && (
              <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
                {detailError}
              </div>
            )}

            {isEditingPost ? (
              <form onSubmit={handleSaveEditPost} className="space-y-3 bg-[var(--surface)] p-4 rounded-xl border border-[var(--primary)]/30">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--primary)]">Edit Discussion</h3>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  placeholder="Discussion title"
                  aria-label="Discussion title"
                  className="w-full bg-[var(--surface-muted)] border border-[var(--border)] rounded-xl px-3 py-2 text-sm text-[var(--text-primary)]"
                />
                <input
                  type="text"
                  value={editPlantTag}
                  onChange={(e) => setEditPlantTag(e.target.value)}
                  placeholder="Plant / species tag (optional)"
                  aria-label="Plant tag"
                  className="w-full bg-[var(--surface-muted)] border border-[var(--border)] rounded-xl px-3 py-2 text-xs text-[var(--text-primary)]"
                />
                <textarea
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                  rows={4}
                  placeholder="Discussion content"
                  aria-label="Discussion content"
                  className="w-full bg-[var(--surface-muted)] border border-[var(--border)] rounded-xl p-3 text-sm text-[var(--text-primary)]"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsEditingPost(false)}
                    className="px-3 py-1.5 rounded-lg text-xs text-[#5A6D57]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingPost}
                    className="px-4 py-1.5 rounded-lg bg-[var(--primary)] text-[var(--surface)] text-xs font-semibold disabled:opacity-50"
                  >
                    {isSavingPost ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-3">
                <h2 id="detail-post-title" className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] leading-snug">
                  {post.title}
                </h2>
                {post.plantTag && (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-[var(--primary)] text-xs font-medium">
                    <Tag className="w-3 h-3" aria-hidden="true" />
                    <span>{post.plantTag}</span>
                  </div>
                )}
                <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-4 text-sm text-[var(--text-primary)] leading-relaxed whitespace-pre-line">
                  {post.content}
                </div>
              </div>
            )}

            {post.photoUrl && (
              <button
                type="button"
                onClick={() => setIsPhotoZoomed(true)}
                aria-label="Zoom attached image"
                className="relative block w-full rounded-xl overflow-hidden border border-[var(--border)] bg-[var(--surface)] group"
              >
                <img
                  src={post.photoUrl}
                  alt={post.title}
                  className="w-full max-h-96 object-contain mx-auto"
                />
                <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-black/70 text-white text-[11px] font-medium opacity-0 group-hover:opacity-100 transition-opacity">
                  <Maximize2 className="w-3 h-3" aria-hidden="true" />
                  Expand
                </span>
              </button>
            )}

            {/* Interaction Bar */}
            <div className="flex items-center justify-between py-2 border-y border-[var(--border)] gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => post.id && onToggleLike(post.id)}
                aria-pressed={hasLiked}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                  hasLiked
                    ? 'bg-[var(--primary)] text-[var(--surface)]'
                    : 'bg-[var(--surface)] text-[#425449] border border-[var(--border)] hover:border-[var(--primary)]/40'
                }`}
              >
                <ThumbsUp className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{post.likesCount || 0}</span>
                <span>Helpful</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleShare}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs font-medium text-[#425449] hover:text-[var(--primary)]"
                >
                  <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{copiedLink ? 'Copied!' : 'Share'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => post.id && onOpenReportModal('post', post.id, post.title)}
                  aria-label="Report inappropriate content"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs font-medium text-[#425449] hover:text-rose-700 hover:bg-rose-50"
                >
                  <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Report</span>
                </button>
              </div>
            </div>

            <CommentList
              comments={comments}
              totalCount={displayedCommentCount}
              hasMore={commentsHasMore}
              isLoading={isLoadingComments}
              isLoadingOlder={isLoadingOlder}
              currentUid={user?.uid}
              isPostAuthor={isAuthor}
              isQuestionPost={post.category === 'question'}
              isMod={isMod}
              onLoadOlder={handleLoadOlder}
              onMarkSolution={handleMarkSolution}
              onEditComment={handleEditComment}
              onDeleteComment={handleDeleteComment}
              onReportComment={(c) =>
                onOpenReportModal('comment', c.id!, `Response by ${c.userName}`)
              }
            />
          </div>

          {/* Comment Composer Footer */}
          <div className="p-4 border-t border-[var(--border)] bg-[var(--surface)]">
            <CommentComposer
              isAuthenticated={Boolean(user)}
              onOpenAuthModal={onOpenAuthModal}
              onSubmit={handleAddComment}
            />
          </div>
        </motion.div>

        {isPhotoZoomed && post.photoUrl && (
          <div
            onClick={() => setIsPhotoZoomed(false)}
            role="dialog"
            aria-modal="true"
            aria-label="Full size image"
            className="fixed inset-0 z-[60] bg-black/90 flex items-center justify-center p-4 cursor-zoom-out"
          >
            <img src={post.photoUrl} alt={post.title} className="max-w-full max-h-full rounded-xl object-contain" />
            <button
              type="button"
              onClick={() => setIsPhotoZoomed(false)}
              aria-label="Close full size image"
              className="absolute top-4 right-4 p-2 rounded-full bg-white/15 text-white hover:bg-white/25"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </AnimatePresence>
  );
};
