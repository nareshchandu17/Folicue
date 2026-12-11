import React, { useState } from 'react';
import { CheckCircle2, Flag, Pencil, Trash2, Loader2, MessageSquare } from 'lucide-react';
import type { ForumComment } from '../../types/forum';
import { MemberAvatar, RoleBadge } from './MemberAvatar';

interface CommentListProps {
  comments: ForumComment[];
  totalCount: number;
  hasMore: boolean;
  isLoading: boolean;
  isLoadingOlder: boolean;
  currentUid?: string;
  isPostAuthor: boolean;
  isQuestionPost: boolean;
  isMod: boolean;
  onLoadOlder: () => void;
  onMarkSolution: (comment: ForumComment) => void;
  onEditComment: (commentId: string, newContent: string) => Promise<void>;
  onDeleteComment: (commentId: string) => void;
  onReportComment: (comment: ForumComment) => void;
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

export const CommentList: React.FC<CommentListProps> = ({
  comments,
  totalCount,
  hasMore,
  isLoading,
  isLoadingOlder,
  currentUid,
  isPostAuthor,
  isQuestionPost,
  isMod,
  onLoadOlder,
  onMarkSolution,
  onEditComment,
  onDeleteComment,
  onReportComment,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async (commentId: string) => {
    if (!editingText.trim() || isSaving) return;
    setIsSaving(true);
    try {
      await onEditComment(commentId, editingText.trim());
      setEditingId(null);
      setEditingText('');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section aria-labelledby="responses-heading" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 id="responses-heading" className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-[var(--primary)]" aria-hidden="true" />
          <span>Responses ({totalCount})</span>
        </h3>

        {hasMore && (
          <button
            type="button"
            onClick={onLoadOlder}
            disabled={isLoadingOlder}
            className="px-3 py-1 rounded-lg bg-[var(--surface-muted)] hover:bg-[var(--border)] border border-[var(--border)] text-xs font-semibold text-[var(--primary)] disabled:opacity-50"
          >
            {isLoadingOlder ? 'Loading...' : 'Load older responses'}
          </button>
        )}
      </div>

      {isLoading ? (
        <div className="py-8 flex justify-center" role="status" aria-label="Loading responses">
          <Loader2 className="w-5 h-5 animate-spin text-[var(--primary)]" />
        </div>
      ) : comments.length === 0 ? (
        <div className="p-6 rounded-xl bg-[var(--surface-muted)] border border-dashed border-[var(--border)] text-center">
          <p className="text-xs font-medium text-[#425449]">No responses yet. Share your advice below.</p>
        </div>
      ) : (
        <ul className="divide-y divide-[var(--border)] bg-[var(--surface)] border border-[var(--border)] rounded-xl overflow-hidden">
          {comments.map((comment) => {
            const isCommentAuthor = Boolean(currentUid && comment.userId === currentUid);
            const isEditing = editingId === comment.id;

            return (
              <li
                key={comment.id}
                className={`p-4 transition-colors ${
                  comment.isSolution ? 'bg-[#F3FBF4] border-l-4 border-l-[var(--primary)]' : ''
                }`}
              >
                {comment.isSolution && (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--success-bg)] border border-emerald-300 text-emerald-900 text-[10px] font-bold uppercase tracking-wide mb-2">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Accepted Solution</span>
                  </div>
                )}

                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <MemberAvatar
                      name={comment.userName}
                      avatarUrl={comment.userAvatar}
                      role={comment.authorRole}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                          {comment.userName}
                        </span>
                        <RoleBadge role={comment.authorRole} />
                      </div>
                      <span className="text-[11px] text-[#5A6D57]">
                        {formatDate(comment.createdAt)}
                        {comment.editedAt ? ' (edited)' : ''}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {isPostAuthor && isQuestionPost && (
                      <button
                        type="button"
                        onClick={() => onMarkSolution(comment)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                          comment.isSolution
                            ? 'bg-[var(--primary)] text-[var(--surface)]'
                            : 'bg-[var(--surface-muted)] text-[#425449] hover:bg-[var(--primary-soft)] hover:text-[var(--primary)]'
                        }`}
                      >
                        <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                        <span>{comment.isSolution ? 'Solution' : 'Mark solution'}</span>
                      </button>
                    )}

                    {(isCommentAuthor || isMod) && !isEditing && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(comment.id!);
                          setEditingText(comment.content);
                        }}
                        aria-label="Edit response"
                        className="p-1.5 rounded-lg text-[#5A6D57] hover:text-[var(--primary)] hover:bg-[var(--surface-muted)]"
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}

                    {(isCommentAuthor || isMod) && (
                      <button
                        type="button"
                        onClick={() => comment.id && onDeleteComment(comment.id)}
                        aria-label="Delete response"
                        className="p-1.5 rounded-lg text-[#5A6D57] hover:text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onReportComment(comment)}
                      aria-label="Report response"
                      className="p-1.5 rounded-lg text-[#5A6D57] hover:text-amber-800 hover:bg-[var(--warning-bg)]"
                    >
                      <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {isEditing ? (
                  <div className="mt-2.5 pl-9 space-y-2">
                    <input
                      type="text"
                      value={editingText}
                      onChange={(e) => setEditingText(e.target.value)}
                      aria-label="Edit response text"
                      className="w-full bg-[var(--surface-muted)] border border-[var(--border)] rounded-lg px-3 py-1.5 text-xs sm:text-sm text-[var(--text-primary)]"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="px-2.5 py-1 text-xs text-[#5A6D57]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => comment.id && handleSave(comment.id)}
                        className="px-3 py-1 rounded-lg bg-[var(--primary)] text-[var(--surface)] text-xs font-semibold disabled:opacity-50"
                      >
                        {isSaving ? 'Saving...' : 'Save'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 pl-9 text-sm text-[var(--text-primary)] leading-relaxed whitespace-pre-line">
                    {comment.content}
                  </p>
                )}

                {comment.photoUrl && (
                  <div className="mt-2.5 pl-9">
                    <img
                      src={comment.photoUrl}
                      alt="Response attachment"
                      loading="lazy"
                      className="max-h-48 rounded-xl border border-[var(--border)] object-cover"
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
