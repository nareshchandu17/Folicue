import React from 'react';
import { ThumbsUp, MessageSquare, Pin, CheckCircle2, Tag, Flag, Share2 } from 'lucide-react';
import type { ForumPost } from '../../types/forum';
import { MemberAvatar, RoleBadge } from './MemberAvatar';

interface DiscussionCardProps {
  post: ForumPost;
  hasLiked: boolean;
  onToggleLike: (postId: string) => void;
  onSelectPost: (post: ForumPost) => void;
  onOpenReport: (targetType: 'post' | 'comment', targetId: string, title?: string) => void;
}

const CATEGORY_LABELS: Record<ForumPost['category'], string> = {
  question: 'Question',
  showcase: 'Showcase',
  tip: 'Tip',
  discussion: 'Discussion',
  identification: 'Plant ID',
};

function parseTimestamp(dateObj: any): Date | null {
  if (!dateObj) return null;
  if (typeof dateObj.toDate === 'function') return dateObj.toDate();
  if (dateObj instanceof Date) return dateObj;
  if (typeof dateObj._seconds === 'number') return new Date(dateObj._seconds * 1000);
  if (typeof dateObj.seconds === 'number') return new Date(dateObj.seconds * 1000);
  const d = new Date(dateObj);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatRelativeDate(dateObj: any): string {
  const d = parseTimestamp(dateObj);
  if (!d) return 'Just now';
  const diffMs = Date.now() - d.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export const DiscussionCard: React.FC<DiscussionCardProps> = ({
  post,
  hasLiked,
  onToggleLike,
  onSelectPost,
  onOpenReport,
}) => {
  const [copied, setCopied] = React.useState(false);

  const handleShare = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!post.id) return;
    const url = `${window.location.origin}/community?post=${encodeURIComponent(post.id)}`;
    navigator.clipboard?.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <article
      className={`bg-[var(--surface)] border rounded-2xl p-5 transition-colors hover:border-[var(--primary)]/35 shadow-[var(--shadow)] ${
        post.isPinned ? 'border-amber-300 bg-[#FFFDF7]' : 'border-[var(--border)]'
      }`}
    >
      {/* Top Meta Row */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <MemberAvatar name={post.userName} avatarUrl={post.userAvatar} role={post.authorRole} size="md" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] truncate">
                {post.userName}
              </span>
              <RoleBadge role={post.authorRole} />
            </div>
            <p className="text-[11px] text-[#5A6D57]">
              {formatRelativeDate(post.createdAt)}
              {post.editedAt ? ' (edited)' : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap justify-end shrink-0">
          {post.isPinned && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--warning-bg)] border border-amber-300 text-amber-900 text-[10px] font-semibold">
              <Pin className="w-3 h-3" aria-hidden="true" />
              Pinned
            </span>
          )}
          {post.isSolved && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--success-bg)] border border-emerald-300 text-emerald-900 text-[10px] font-semibold">
              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
              Solved
            </span>
          )}
          {post.status === 'hidden' && (
            <span className="px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-800 text-[10px] font-semibold">
              Hidden
            </span>
          )}
          <span className="px-2.5 py-0.5 rounded-full bg-[var(--surface-muted)] border border-[var(--border)] text-[#425449] text-[11px] font-medium">
            {CATEGORY_LABELS[post.category] || 'Discussion'}
          </span>
        </div>
      </div>

      {/* Main Content */}
      <div className="mt-3 space-y-2">
        <h3 className="text-base sm:text-lg font-bold text-[var(--text-primary)] leading-snug">
          <button
            type="button"
            onClick={() => onSelectPost(post)}
            className="text-left text-[var(--text-primary)] hover:text-[var(--primary)] transition-colors focus-visible:outline-none focus-visible:underline"
          >
            {post.title}
          </button>
        </h3>

        {post.plantTag && (
          <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--surface-muted)] border border-[var(--border)] text-[11px] text-[var(--primary)] font-medium">
            <Tag className="w-3 h-3" aria-hidden="true" />
            <span>{post.plantTag}</span>
          </div>
        )}

        <p
          onClick={() => onSelectPost(post)}
          className="text-sm text-[#425449] leading-relaxed line-clamp-3 cursor-pointer"
        >
          {post.content}
        </p>

        {post.photoUrl && (
          <button
            type="button"
            onClick={() => onSelectPost(post)}
            aria-label={`View image for ${post.title}`}
            className="block w-full mt-2 rounded-xl overflow-hidden border border-[var(--border)] bg-[var(--surface-muted)] max-h-72 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
          >
            <img
              src={post.photoUrl}
              alt={post.title}
              loading="lazy"
              className="w-full h-56 sm:h-64 object-cover hover:scale-[1.01] transition-transform duration-300"
            />
          </button>
        )}
      </div>

      {/* Footer Actions */}
      <div className="mt-4 pt-3 border-t border-[var(--border)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => post.id && onToggleLike(post.id)}
            aria-pressed={hasLiked}
            aria-label={`Helpful (${post.likesCount || 0})`}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] ${
              hasLiked
                ? 'bg-[var(--primary)] text-[var(--surface)]'
                : 'bg-[var(--surface-muted)] text-[#425449] hover:text-[var(--primary)] border border-[var(--border)]'
            }`}
          >
            <ThumbsUp className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{post.likesCount || 0}</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectPost(post)}
            aria-label={`View responses (${post.commentsCount || 0})`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--surface-muted)] hover:bg-[var(--border)] text-[#425449] hover:text-[var(--text-primary)] border border-[var(--border)] text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
          >
            <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{post.commentsCount || 0}</span>
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleShare}
            aria-label="Copy discussion link"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs text-[#5A6D57] hover:text-[var(--primary)] hover:bg-[var(--surface-muted)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
          >
            <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{copied ? 'Copied' : 'Share'}</span>
          </button>

          <button
            type="button"
            onClick={() => post.id && onOpenReport('post', post.id, post.title)}
            aria-label="Report discussion"
            className="p-1.5 rounded-lg text-[#5A6D57] hover:text-rose-700 hover:bg-rose-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600"
          >
            <Flag className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
};
