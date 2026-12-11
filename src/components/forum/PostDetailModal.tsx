import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, 
  ThumbsUp, 
  MessageSquare, 
  CheckCircle2, 
  Pin, 
  Share2, 
  Flag, 
  Trash2, 
  EyeOff, 
  Send, 
  Image as ImageIcon, 
  Sparkles, 
  Loader2, 
  Tag, 
  AlertTriangle,
  ChevronDown,
  Pencil
} from 'lucide-react';
import { ForumPost, ForumComment } from '../../types/forum';
import { 
  fetchPostCommentsPage,
  addForumComment, 
  updateForumComment,
  toggleMarkSolution, 
  deleteForumComment 
} from '../../services/forum';
import { uploadCommunityImage, deleteCommunityMedia } from '../../services/communityMedia';
import { useAuth } from '../../hooks/useAuth';
import { checkContentSafety, isPrivilegedRole } from '../../utils/moderation';

interface PostDetailModalProps {
  post: ForumPost | null;
  isOpen: boolean;
  onClose: () => void;
  hasLiked: boolean;
  onToggleLike: (postId: string) => void;
  onUpdatePost?: (
    postId: string,
    data: {
      title?: string;
      content?: string;
      plantTag?: string | null;
      photoUrl?: string | null;
      photoStoragePath?: string | null;
    }
  ) => Promise<void>;
  onTogglePin?: (postId: string, isPinned: boolean) => void;
  onToggleSolve?: (postId: string, isSolved: boolean) => void;
  onHidePost?: (postId: string, status: 'active' | 'hidden') => void;
  onDeletePost?: (postId: string) => void;
  onOpenReportModal: (targetType: 'post' | 'comment', targetId: string, title?: string) => void;
  onOpenAuthModal?: () => void;
}

export const PostDetailModal: React.FC<PostDetailModalProps> = ({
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
  onOpenAuthModal
}) => {
  const { user, isModerator: isMod } = useAuth();
  const [comments, setComments] = useState<ForumComment[]>([]);
  const [commentsCursor, setCommentsCursor] = useState<string | null>(null);
  const [commentsHasMore, setCommentsHasMore] = useState(false);
  const [isLoadingComments, setIsLoadingComments] = useState(false);
  const [isLoadingOlderComments, setIsLoadingOlderComments] = useState(false);

  const [commentText, setCommentText] = useState('');
  const [commentPhoto, setCommentPhoto] = useState<string | null>(null);
  const [commentPhotoPath, setCommentPhotoPath] = useState<string | null>(null);
  const [isUploadingCommentPhoto, setIsUploadingCommentPhoto] = useState(false);
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [commentWarning, setCommentWarning] = useState<string | null>(null);
  const [isPhotoZoomed, setIsPhotoZoomed] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showModMenu, setShowModMenu] = useState(false);

  // Edit post state
  const [isEditingPost, setIsEditingPost] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [editPlantTag, setEditPlantTag] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [isSavingPost, setIsSavingPost] = useState(false);

  // Edit comment state
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentText, setEditingCommentText] = useState('');
  const [isSavingComment, setIsSavingComment] = useState(false);

  // Local solved override so UI updates immediately when solution is toggled
  const [localSolved, setLocalSolved] = useState<boolean | undefined>(undefined);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const commentsEndRef = useRef<HTMLDivElement>(null);

  const isAuthor = user?.uid && post?.userId === user.uid;

  const loadInitialComments = useCallback(async (postId: string) => {
    setIsLoadingComments(true);
    try {
      const res = await fetchPostCommentsPage(postId, { limit: 20 });
      setComments(res.comments || []);
      setCommentsCursor(res.nextCursor);
      setCommentsHasMore(res.hasMore);
    } catch (err) {
      console.warn('Could not load comments:', err);
      setComments([]);
    } finally {
      setIsLoadingComments(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen || !post?.id) return;
    setLocalSolved(undefined);
    setIsEditingPost(false);
    setEditingCommentId(null);
    void loadInitialComments(post.id);
  }, [isOpen, post?.id, loadInitialComments]);

  const handleLoadOlderComments = async () => {
    if (!post?.id || !commentsHasMore || !commentsCursor || isLoadingOlderComments) return;
    setIsLoadingOlderComments(true);
    try {
      const res = await fetchPostCommentsPage(post.id, { limit: 20, cursor: commentsCursor });
      setComments((prev) => {
        const seen = new Set(prev.map((c) => c.id));
        const older = (res.comments || []).filter((c) => c.id && !seen.has(c.id));
        return [...older, ...prev];
      });
      setCommentsCursor(res.nextCursor);
      setCommentsHasMore(res.hasMore);
    } catch (err) {
      console.warn('Could not load older comments:', err);
    } finally {
      setIsLoadingOlderComments(false);
    }
  };

  if (!isOpen || !post) return null;

  const effectiveSolved = localSolved !== undefined ? localSolved : !!post.isSolved;
  const displayedCommentCount = Math.max(comments.length, post.commentsCount || 0);

  const handleTextChange = (text: string) => {
    setCommentText(text);
    const safety = checkContentSafety(text);
    if (!safety.isSafe) {
      setCommentWarning(safety.warningMessage || 'Restricted terminology detected.');
    } else {
      setCommentWarning(null);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCommentError(null);
    setIsUploadingCommentPhoto(true);
    try {
      if (commentPhotoPath) {
        await deleteCommunityMedia(commentPhotoPath);
      }
      const uploaded = await uploadCommunityImage(file, 'comments');
      setCommentPhoto(uploaded.url);
      setCommentPhotoPath(uploaded.storagePath);
    } catch (err: any) {
      setCommentError(err?.message || 'Failed to upload comment image.');
      if (fileInputRef.current) fileInputRef.current.value = '';
    } finally {
      setIsUploadingCommentPhoto(false);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuthModal?.();
      return;
    }
    if (!commentText.trim() || isUploadingCommentPhoto) return;

    const safety = checkContentSafety(commentText);
    if (!safety.isSafe) {
      setCommentError(safety.warningMessage || 'Violates community guidelines.');
      return;
    }

    setIsSubmittingComment(true);
    setCommentError(null);
    try {
      const commentId = await addForumComment(post.id!, commentText.trim(), commentPhoto, commentPhotoPath);
      const newComment: ForumComment = {
        id: commentId,
        postId: post.id!,
        userId: user.uid,
        userName: user.displayName || user.email?.split('@')[0] || 'Botanist',
        userAvatar: user.photoURL || undefined,
        content: commentText.trim(),
        photoUrl: commentPhoto,
        photoStoragePath: commentPhotoPath,
        isSolution: false,
        likesCount: 0,
        status: 'active',
        createdAt: new Date(),
      };
      setComments((prev) => [...prev, newComment]);
      setCommentText('');
      setCommentPhoto(null);
      setCommentPhotoPath(null);
      setTimeout(() => {
        commentsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 150);
    } catch (err: any) {
      setCommentError(err.message || 'Failed to submit comment.');
      if (commentPhotoPath) {
        void deleteCommunityMedia(commentPhotoPath);
        setCommentPhoto(null);
        setCommentPhotoPath(null);
      }
    } finally {
      setIsSubmittingComment(false);
    }
  };

  const handleSaveCommentEdit = async (commentId: string) => {
    if (!post.id || !editingCommentText.trim()) return;
    setIsSavingComment(true);
    try {
      await updateForumComment(post.id, commentId, { content: editingCommentText.trim() });
      setComments((prev) =>
        prev.map((c) =>
          c.id === commentId
            ? { ...c, content: editingCommentText.trim(), editedAt: new Date(), updatedAt: new Date() }
            : c
        )
      );
      setEditingCommentId(null);
      setEditingCommentText('');
    } catch (err: any) {
      setCommentError(err.message || 'Failed to update comment.');
    } finally {
      setIsSavingComment(false);
    }
  };

  const handleStartEditPost = () => {
    setEditTitle(post.title);
    setEditContent(post.content);
    setEditPlantTag(post.plantTag || '');
    setEditError(null);
    setIsEditingPost(true);
    setShowModMenu(false);
  };

  const handleSavePostEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!post.id || !onUpdatePost) return;
    if (editTitle.trim().length < 3) {
      setEditError('Title must be at least 3 characters.');
      return;
    }
    if (editContent.trim().length < 10) {
      setEditError('Content must be at least 10 characters.');
      return;
    }
    setIsSavingPost(true);
    setEditError(null);
    try {
      await onUpdatePost(post.id, {
        title: editTitle.trim(),
        content: editContent.trim(),
        plantTag: editPlantTag.trim() || null,
      });
      setIsEditingPost(false);
    } catch (err: any) {
      setEditError(err.message || 'Failed to update discussion.');
    } finally {
      setIsSavingPost(false);
    }
  };

  const handleShare = () => {
    const shareUrl = post.id
      ? `${window.location.origin}/community?post=${encodeURIComponent(post.id)}`
      : window.location.href;
    navigator.clipboard.writeText(shareUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleMarkSolution = async (comment: ForumComment) => {
    if (!comment.id || !post.id) return;
    try {
      const res = await toggleMarkSolution(post.id, comment.id, !!comment.isSolution);
      setComments((prev) =>
        prev.map((c) => ({
          ...c,
          isSolution: c.id === comment.id ? res.isSolution : false,
        }))
      );
      setLocalSolved(res.isSolution);
    } catch (err: any) {
      setCommentError(err.message || 'Error toggling solution.');
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!post.id || !confirm('Delete this response?')) return;
    try {
      await deleteForumComment(post.id, commentId);
      setComments((prev) => prev.filter((c) => c.id !== commentId));
    } catch (err: any) {
      setCommentError(err.message || 'Error deleting comment.');
    }
  };

  const formatDate = (dateObj: any) => {
    if (!dateObj) return 'Just now';
    const d = dateObj.toDate ? dateObj.toDate() : (dateObj instanceof Date ? dateObj : new Date(dateObj));
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-md">
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 10 }}
          className="relative w-full max-w-3xl bg-[var(--surface-muted)] border border-[var(--border)] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        >
          {/* Header Bar */}
          <div className="flex items-center justify-between p-4 sm:p-5 border-b border-[var(--border)] bg-[var(--surface)]">
            <div className="flex items-center gap-3">
              <div className="relative">
                <img
                  src={post.userAvatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=120&q=80'}
                  alt={post.userName}
                  className="w-10 h-10 rounded-full object-cover border border-[var(--primary)]/25"
                />
                {isPrivilegedRole(post.authorRole) && (
                  <div className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-amber-500 text-[var(--text-primary)] flex items-center justify-center text-[9px] font-black" title="Botanical Moderator">
                    ✓
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="text-sm font-bold text-[var(--text-primary)]">{post.userName}</h4>
                  {isPrivilegedRole(post.authorRole) && (
                    <span className="px-2 py-0.5 rounded-full bg-[var(--warning-bg)] text-amber-700 font-mono text-[9px] uppercase font-bold border border-amber-300/80">
                      Mod
                    </span>
                  )}
                  <span className="text-[11px] text-[#5A6D57]">
                    • {formatDate(post.createdAt)}
                    {post.editedAt ? ' (edited)' : ''}
                  </span>
                </div>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="px-2 py-0.5 rounded-full bg-[var(--surface-muted)] border border-[var(--border)] text-[10px] text-[var(--primary)] capitalize font-medium">
                    {post.category}
                  </span>
                  {post.isPinned && (
                    <span className="inline-flex items-center gap-1 text-[10px] text-amber-700 font-medium">
                      <Pin className="w-3 h-3" /> Pinned
                    </span>
                  )}
                  {effectiveSolved && (
                    <span className="inline-flex items-center gap-1 text-[10px] text-[var(--primary)] font-medium bg-[var(--surface-muted)] px-2 py-0.5 rounded-full border border-[var(--primary)]/25">
                      <CheckCircle2 className="w-3 h-3" /> Solved
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {(isMod || isAuthor) && (
                <div className="relative">
                  <button
                    onClick={() => setShowModMenu(!showModMenu)}
                    className="p-2 rounded-lg text-[#5A6D57] hover:text-[var(--primary)] hover:bg-[var(--primary-soft)]/60 transition-colors flex items-center gap-1 text-xs"
                  >
                    <span>Manage</span>
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>

                  {showModMenu && (
                    <div className="absolute right-0 top-full mt-1 w-44 rounded-xl bg-[var(--surface)] border border-[var(--border)] shadow-xl py-1 z-30 text-xs">
                      {(isAuthor || isMod) && onUpdatePost && (
                        <button
                          onClick={handleStartEditPost}
                          className="w-full px-3 py-2 text-left hover:bg-[var(--primary-soft)]/60 text-[var(--text-primary)] flex items-center gap-2"
                        >
                          <Pencil className="w-3.5 h-3.5 text-[var(--primary)]" />
                          Edit Discussion
                        </button>
                      )}
                      {isMod && (
                        <button
                          onClick={() => {
                            onTogglePin?.(post.id!, !!post.isPinned);
                            setShowModMenu(false);
                          }}
                          className="w-full px-3 py-2 text-left hover:bg-[var(--primary-soft)]/60 text-[var(--text-primary)] flex items-center gap-2"
                        >
                          <Pin className="w-3.5 h-3.5 text-amber-700" />
                          {post.isPinned ? 'Unpin Discussion' : 'Pin to Top'}
                        </button>
                      )}
                      {isMod && (
                        <button
                          onClick={() => {
                            onHidePost?.(post.id!, post.status === 'hidden' ? 'active' : 'hidden');
                            setShowModMenu(false);
                          }}
                          className="w-full px-3 py-2 text-left hover:bg-[var(--primary-soft)]/60 text-[var(--text-primary)] flex items-center gap-2"
                        >
                          <EyeOff className="w-3.5 h-3.5 text-[#5A6D57]" />
                          {post.status === 'hidden' ? 'Unhide Post' : 'Hide from Public'}
                        </button>
                      )}
                      {(isAuthor || isMod) && (
                        <button
                          onClick={() => {
                            if (confirm('Permanently delete this discussion?')) {
                              onDeletePost?.(post.id!);
                              onClose();
                            }
                          }}
                          className="w-full px-3 py-2 text-left hover:bg-rose-50 text-rose-700 flex items-center gap-2 border-t border-[var(--border)]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete Post
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              <button
                onClick={onClose}
                className="p-2 rounded-lg text-[#5A6D57] hover:text-[var(--primary)] hover:bg-[var(--primary-soft)]/60 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Scrollable Post & Responses Area */}
          <div className="flex-1 overflow-y-auto p-5 space-y-6">
            {isEditingPost ? (
              <form onSubmit={handleSavePostEdit} className="space-y-3 bg-[var(--surface)] p-4 rounded-xl border border-[var(--primary)]/30">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--primary)]">Edit Discussion</h4>
                {editError && (
                  <div className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">{editError}</div>
                )}
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full bg-[var(--surface-muted)] border border-[var(--border)] rounded-xl px-3 py-2 text-sm text-[var(--text-primary)]"
                  placeholder="Discussion title"
                />
                <input
                  type="text"
                  value={editPlantTag}
                  onChange={(e) => setEditPlantTag(e.target.value)}
                  className="w-full bg-[var(--surface-muted)] border border-[var(--border)] rounded-xl px-3 py-2 text-xs text-[var(--text-primary)]"
                  placeholder="Plant / species tag (optional)"
                />
                <textarea
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                  rows={4}
                  className="w-full bg-[var(--surface-muted)] border border-[var(--border)] rounded-xl p-3 text-sm text-[var(--text-primary)]"
                  placeholder="Discussion content"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsEditingPost(false)}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium text-[#5A6D57] hover:bg-[var(--surface-muted)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingPost}
                    className="px-4 py-1.5 rounded-lg bg-[var(--primary)] text-[var(--surface)] text-xs font-bold disabled:opacity-50"
                  >
                    {isSavingPost ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            ) : (
              <>
                {/* Title & Tag */}
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] leading-snug">
                    {post.title}
                  </h2>
                  {post.plantTag && (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--primary)] text-xs mt-2 font-medium">
                      <Tag className="w-3 h-3 text-[var(--primary)]" />
                      <span>{post.plantTag}</span>
                    </div>
                  )}
                </div>

                {/* Post Content */}
                <div className="text-[var(--text-primary)] text-sm leading-relaxed whitespace-pre-line bg-[var(--surface)] p-4 rounded-xl border border-[var(--border)]">
                  {post.content}
                </div>
              </>
            )}

            {/* Attached Garden Photo */}
            {post.photoUrl && (
              <div className="space-y-1.5">
                <div 
                  onClick={() => setIsPhotoZoomed(true)}
                  className="rounded-xl overflow-hidden border border-[var(--border)] bg-black/50 cursor-pointer group relative max-h-96"
                >
                  <img
                    src={post.photoUrl}
                    alt="Garden Attachment"
                    loading="lazy"
                    className="w-full h-auto max-h-96 object-contain mx-auto group-hover:scale-[1.01] transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 text-white text-xs font-semibold">
                    <Sparkles className="w-4 h-4 text-[var(--primary)]" />
                    Click to Zoom Fullscreen
                  </div>
                </div>
              </div>
            )}

            {/* Post Interaction Bar */}
            <div className="flex items-center justify-between py-3 border-y border-[var(--border)] gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => onToggleLike(post.id!)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                    hasLiked
                      ? 'bg-[var(--primary)] text-[var(--surface)] shadow-[var(--shadow)]'
                      : 'bg-[var(--surface)] hover:bg-[var(--primary-soft)]/60 text-[#425449] border border-[var(--border)]'
                  }`}
                >
                  <ThumbsUp className={`w-3.5 h-3.5 ${hasLiked ? 'fill-slate-950' : ''}`} />
                  <span>{post.likesCount || 0}</span>
                  <span className="hidden sm:inline">Helpful</span>
                </button>

                <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--surface)] text-[#5A6D57] text-xs font-medium border border-[var(--border)]">
                  <MessageSquare className="w-3.5 h-3.5 text-[var(--primary)]" />
                  <span>{displayedCommentCount} Responses</span>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={handleShare}
                  className="p-2 rounded-xl bg-[var(--surface)] hover:bg-[var(--primary-soft)]/60 text-[#5A6D57] hover:text-[var(--primary)] border border-[var(--border)] text-xs inline-flex items-center gap-1.5 transition-colors"
                  title="Copy link"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span className="text-[11px]">{copiedLink ? 'Copied!' : 'Share'}</span>
                </button>

                <button
                  onClick={() => onOpenReportModal('post', post.id!, post.title)}
                  className="p-2 rounded-xl bg-[var(--surface)] hover:bg-rose-50 text-[#5A6D57] hover:text-rose-700 border border-[var(--border)] text-xs inline-flex items-center gap-1.5 transition-colors"
                  title="Report inappropriate content"
                >
                  <Flag className="w-3.5 h-3.5" />
                  <span className="text-[11px] hidden sm:inline">Report</span>
                </button>
              </div>
            </div>

            {/* Comments Section */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-[var(--primary)]" />
                  <span>Community Responses</span>
                  <span className="text-xs text-[var(--primary)] font-mono">({displayedCommentCount})</span>
                </h3>
                {commentsHasMore && (
                  <button
                    type="button"
                    onClick={handleLoadOlderComments}
                    disabled={isLoadingOlderComments}
                    className="px-3 py-1 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs font-semibold text-[var(--primary)] hover:bg-[var(--primary-soft)]/60 disabled:opacity-50"
                  >
                    {isLoadingOlderComments ? 'Loading...' : 'Load Older Comments'}
                  </button>
                )}
              </div>

              {isLoadingComments ? (
                <div className="py-8 text-center">
                  <Loader2 className="w-6 h-6 text-[var(--primary)] animate-spin mx-auto" />
                </div>
              ) : comments.length === 0 ? (
                <div className="p-8 rounded-xl bg-[var(--surface)] border border-dashed border-[var(--border)] text-center space-y-2">
                  <MessageSquare className="w-8 h-8 text-[var(--text-secondary)] mx-auto" />
                  <p className="text-xs font-medium text-[#425449]">No responses yet</p>
                  <p className="text-[11px] text-[var(--text-secondary)] max-w-xs mx-auto">
                    Be the first botanist to share advice, insights, or solutions for this post!
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {comments.map((comment) => {
                    const isCommentAuthor = user?.uid && comment.userId === user.uid;
                    const isEditingThis = editingCommentId === comment.id;
                    return (
                      <div
                        key={comment.id}
                        className={`p-4 rounded-xl border transition-all ${
                          comment.isSolution
                            ? 'bg-[var(--surface-muted)] border-[var(--primary)]/25 shadow-[var(--shadow)]'
                            : 'bg-[var(--surface)] border-[var(--border)]'
                        }`}
                      >
                        {comment.isSolution && (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--primary-soft)] text-[var(--primary)] font-bold text-[10px] uppercase tracking-wider mb-2 border border-[var(--primary)]/25">
                            <CheckCircle2 className="w-3.5 h-3.5 text-[var(--primary)]" />
                            Accepted Solution by Author
                          </div>
                        )}

                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-2.5">
                            <img
                              src={comment.userAvatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=120&q=80'}
                              alt={comment.userName}
                              className="w-8 h-8 rounded-full object-cover border border-[var(--border)]"
                            />
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-bold text-[var(--text-primary)]">{comment.userName}</span>
                                {isPrivilegedRole(comment.authorRole) && (
                                  <span className="px-1.5 py-0.2 rounded bg-[var(--warning-bg)] text-amber-700 font-mono text-[8px] uppercase font-bold border border-amber-300/80">
                                    Mod
                                  </span>
                                )}
                              </div>
                              <span className="text-[10px] text-[#5A6D57]">
                                {formatDate(comment.createdAt)}
                                {comment.editedAt ? ' (edited)' : ''}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1">
                            {isAuthor && post.category === 'question' && (
                              <button
                                onClick={() => handleMarkSolution(comment)}
                                className={`px-2 py-1 rounded-lg text-[10px] font-semibold transition-colors flex items-center gap-1 ${
                                  comment.isSolution
                                    ? 'bg-[var(--primary)] text-[var(--surface)] font-bold'
                                    : 'bg-[var(--surface-muted)] text-[#425449] hover:bg-[var(--primary-soft)]/70 hover:text-[#1E3310]'
                                }`}
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                {comment.isSolution ? 'Solution' : 'Mark Solution'}
                              </button>
                            )}

                            {(isCommentAuthor || isMod) && !isEditingThis && (
                              <button
                                onClick={() => {
                                  setEditingCommentId(comment.id!);
                                  setEditingCommentText(comment.content);
                                }}
                                className="p-1 rounded-lg text-[var(--text-secondary)] hover:text-[var(--primary)] hover:bg-[var(--primary-soft)]/60 transition-colors"
                                title="Edit response"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {(isCommentAuthor || isMod) && (
                              <button
                                onClick={() => handleDeleteComment(comment.id!)}
                                className="p-1 rounded-lg text-[var(--text-secondary)] hover:text-rose-700 hover:bg-rose-50 transition-colors"
                                title="Delete response"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}

                            <button
                              onClick={() => onOpenReportModal('comment', comment.id!, `Comment by ${comment.userName}`)}
                              className="p-1 rounded-lg text-[var(--text-secondary)] hover:text-amber-700 transition-colors"
                              title="Report response"
                            >
                              <Flag className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {isEditingThis ? (
                          <div className="mt-2.5 pl-10 space-y-2">
                            <input
                              type="text"
                              value={editingCommentText}
                              onChange={(e) => setEditingCommentText(e.target.value)}
                              className="w-full bg-[var(--surface-muted)] border border-[var(--border)] rounded-lg px-3 py-1.5 text-xs text-[var(--text-primary)]"
                            />
                            <div className="flex gap-2 justify-end">
                              <button
                                type="button"
                                onClick={() => setEditingCommentId(null)}
                                className="px-2.5 py-1 text-[11px] text-[#5A6D57]"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={isSavingComment}
                                onClick={() => handleSaveCommentEdit(comment.id!)}
                                className="px-3 py-1 rounded-lg bg-[var(--primary)] text-[var(--surface)] text-[11px] font-bold"
                              >
                                {isSavingComment ? 'Saving...' : 'Save'}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="text-xs sm:text-sm text-[var(--text-primary)] mt-2.5 leading-relaxed whitespace-pre-line pl-10">
                            {comment.content}
                          </div>
                        )}

                        {comment.photoUrl && (
                          <div className="mt-2.5 pl-10">
                            <img
                              src={comment.photoUrl}
                              alt="Response attachment"
                              loading="lazy"
                              className="max-h-48 rounded-xl border border-[var(--border)] object-cover"
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                  <div ref={commentsEndRef} />
                </div>
              )}
            </div>
          </div>

          {/* Comment Composer Footer */}
          <div className="p-4 border-t border-[var(--border)] bg-[var(--surface)]">
            {user ? (
              <form onSubmit={handleAddComment} className="space-y-2">
                {commentPhoto && (
                  <div className="flex items-center gap-2 p-2 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)] w-fit">
                    <img src={commentPhoto} alt="Preview" className="w-12 h-12 rounded object-cover" />
                    <button
                      type="button"
                      onClick={() => {
                        if (commentPhotoPath) void deleteCommunityMedia(commentPhotoPath);
                        setCommentPhoto(null);
                        setCommentPhotoPath(null);
                      }}
                      className="p-1 rounded-full bg-rose-500/20 text-rose-700 hover:bg-rose-500/40"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {commentWarning && (
                  <div className="p-2 rounded-lg bg-[var(--warning-bg)] border border-amber-300/80 text-amber-700 text-xs flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                    <span>{commentWarning}</span>
                  </div>
                )}

                {commentError && (
                  <div className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-700 shrink-0" />
                    <span>{commentError}</span>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <input
                    type="file"
                    ref={fileInputRef}
                    accept="image/*"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={isUploadingCommentPhoto}
                    onClick={() => fileInputRef.current?.click()}
                    className="p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-[#5A6D57] hover:text-[#1E3310] hover:border-[var(--primary)]/50 transition-colors disabled:opacity-50"
                    title="Attach botanical photo"
                  >
                    {isUploadingCommentPhoto ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImageIcon className="w-4 h-4" />}
                  </button>

                  <input
                    type="text"
                    value={commentText}
                    onChange={(e) => handleTextChange(e.target.value)}
                    placeholder="Contribute your botanical advice or answer..."
                    className="flex-1 bg-[var(--surface)] border border-[var(--border)] rounded-xl px-4 py-2.5 text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:border-[var(--primary)]"
                  />

                  <button
                    type="submit"
                    disabled={isSubmittingComment || isUploadingCommentPhoto || !commentText.trim() || !!commentWarning}
                    className="px-4 py-2.5 rounded-xl bg-[var(--primary)] hover:bg-[#213712] text-[var(--surface)] font-bold text-xs transition-all shadow-[var(--shadow)] disabled:opacity-50 inline-flex items-center gap-1.5"
                  >
                    {isSubmittingComment ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    <span className="hidden sm:inline">Reply</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)]">
                <span className="text-xs text-[#425449]">Sign in to join the conversation and help fellow gardeners.</span>
                <button
                  onClick={onOpenAuthModal}
                  className="px-4 py-1.5 rounded-lg bg-[var(--primary)] hover:bg-[#213712] text-[var(--surface)] font-bold text-xs transition-colors"
                >
                  Sign In
                </button>
              </div>
            )}
          </div>
        </motion.div>

        {/* Lightbox photo zoom */}
        {isPhotoZoomed && post.photoUrl && (
          <div 
            onClick={() => setIsPhotoZoomed(false)}
            className="fixed inset-0 z-[60] bg-black/95 flex items-center justify-center p-4 cursor-zoom-out"
          >
            <img src={post.photoUrl} alt="Full View" className="max-w-full max-h-full rounded-xl object-contain" />
            <button className="absolute top-4 right-4 p-2 rounded-full bg-white/10 text-white hover:bg-white/20">
              <X className="w-6 h-6" />
            </button>
          </div>
        )}
      </div>
    </AnimatePresence>
  );
};
