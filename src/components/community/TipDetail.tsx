import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Award, ThumbsUp, ThumbsDown, Share2, Pencil, Trash2 } from 'lucide-react';
import type { CommunityTip } from '../../services/communityTips';
import { MemberAvatar } from './MemberAvatar';

interface TipDetailProps {
  tip: CommunityTip | null;
  isOpen: boolean;
  currentUid?: string;
  isModerator: boolean;
  onClose: () => void;
  onVote: (tipId: string, type: 'up' | 'down') => void;
  onEdit: (tip: CommunityTip) => void;
  onDelete: (tipId: string) => void;
  onCurate: (tipId: string, isCurated: boolean) => void;
}

export const TipDetail: React.FC<TipDetailProps> = ({
  tip,
  isOpen,
  currentUid,
  isModerator,
  onClose,
  onVote,
  onEdit,
  onDelete,
  onCurate,
}) => {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !tip) return null;

  const canManage = Boolean((currentUid && tip.userId === currentUid) || isModerator);

  const handleShare = () => {
    const shareUrl = `${window.location.origin}/community?tab=tips&tip=${encodeURIComponent(tip.id)}`;
    navigator.clipboard?.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#202B26]/55 backdrop-blur-xs">
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="tip-detail-title"
          initial={{ opacity: 0, scale: 0.97, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.97, y: 8 }}
          className="w-full max-w-2xl bg-[var(--surface)] border border-[var(--border)] rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        >
          <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border)]">
            <div className="flex items-center gap-2.5">
              <MemberAvatar name={tip.userName || 'Gardener'} size="md" />
              <div>
                <p className="text-sm font-bold text-[var(--text-primary)]">{tip.userName || 'Gardener'}</p>
                <span className="text-xs text-[#5A6D57]">{tip.plantCategory || 'General'}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close tip details"
              className="p-2 rounded-lg text-[#5A6D57] hover:text-[var(--text-primary)] hover:bg-[var(--surface-muted)]"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {tip.isCurated && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--primary-soft)] border border-[var(--primary)]/20 text-[var(--primary)] text-xs font-bold">
                <Award className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Curated by Folicue</span>
              </span>
            )}

            <h2 id="tip-detail-title" className="font-display text-2xl sm:text-3xl font-normal text-[var(--text-primary)] leading-snug">
              {tip.title || 'Plant care tip'}
            </h2>

            <p className="text-sm sm:text-base text-[#202B26] leading-relaxed whitespace-pre-line bg-[var(--surface-muted)] p-4 rounded-xl border border-[var(--border)]">
              {tip.tip}
            </p>

            {tip.photoUrl && (
              <img
                src={tip.photoUrl}
                alt={tip.title || 'Plant care tip'}
                className="w-full max-h-80 object-contain rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]"
              />
            )}
          </div>

          <div className="px-5 py-4 border-t border-[var(--border)] bg-[var(--surface-muted)] flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onVote(tip.id, 'up')}
                aria-pressed={tip.userVote === 'up'}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  tip.userVote === 'up'
                    ? 'bg-[var(--primary)] text-[var(--surface)]'
                    : 'bg-[var(--surface)] text-[#425449] border border-[var(--border)]'
                }`}
              >
                <ThumbsUp className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Helpful ({tip.upvotes || 0})</span>
              </button>

              <button
                type="button"
                onClick={() => onVote(tip.id, 'down')}
                aria-pressed={tip.userVote === 'down'}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  tip.userVote === 'down'
                    ? 'bg-rose-700 text-white'
                    : 'bg-[var(--surface)] text-[#425449] border border-[var(--border)]'
                }`}
              >
                <ThumbsDown className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{tip.downvotes || 0}</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleShare}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs font-medium text-[#425449]"
              >
                <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{copied ? 'Copied!' : 'Share'}</span>
              </button>

              {isModerator && (
                <button
                  type="button"
                  onClick={() => onCurate(tip.id, !tip.isCurated)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--warning-bg)] border border-amber-300 text-amber-900 text-xs font-semibold"
                >
                  <Award className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{tip.isCurated ? 'Uncurate' : 'Curate'}</span>
                </button>
              )}

              {canManage && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onEdit(tip);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs font-medium text-[#425449]"
                  >
                    <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (confirm('Delete this tip?')) {
                        onDelete(tip.id);
                        onClose();
                      }
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Delete</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
