import React from 'react';
import { Award, ThumbsUp, ThumbsDown, Pencil, Trash2, Droplets, Sun, Wind, ShieldAlert, Sparkles } from 'lucide-react';
import type { CommunityTip } from '../../services/communityTips';
import { MemberAvatar } from './MemberAvatar';

interface TipCardProps {
  tip: CommunityTip;
  currentUid?: string;
  isModerator: boolean;
  onSelect: (tip: CommunityTip) => void;
  onVote: (tipId: string, type: 'up' | 'down') => void;
  onEdit: (tip: CommunityTip) => void;
  onDelete: (tipId: string) => void;
  onCurate: (tipId: string, isCurated: boolean) => void;
}

const CategoryIcon: React.FC<{ category?: string }> = ({ category }) => {
  switch (category) {
    case 'Watering':
      return <Droplets className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'Light':
      return <Sun className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'Soil':
      return <Wind className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'Pests':
      return <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />;
    default:
      return <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />;
  }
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

function formatDate(dateObj: any): string {
  const d = parseTimestamp(dateObj);
  if (!d) return 'Recently';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export const TipCard: React.FC<TipCardProps> = ({
  tip,
  currentUid,
  isModerator,
  onSelect,
  onVote,
  onEdit,
  onDelete,
  onCurate,
}) => {
  const canManage = Boolean((currentUid && tip.userId === currentUid) || isModerator);

  return (
    <article
      className={`bg-[var(--surface)] border rounded-2xl p-5 flex flex-col justify-between transition-colors hover:border-[var(--primary)]/35 shadow-[var(--shadow)] ${
        tip.isCurated ? 'border-[var(--primary)]/35 bg-[#FAFDF9]' : 'border-[var(--border)]'
      }`}
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--surface-muted)] border border-[var(--border)] text-[11px] font-semibold text-[#425449]">
            <CategoryIcon category={tip.plantCategory} />
            <span>{tip.plantCategory || 'General'}</span>
          </span>

          {tip.isCurated && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--primary-soft)] border border-[var(--primary)]/20 text-[var(--primary)] text-[10px] font-bold">
              <Award className="w-3 h-3" aria-hidden="true" />
              <span>Curated by Folicue</span>
            </span>
          )}
        </div>

        <h3 className="font-display text-xl font-normal text-[var(--text-primary)] leading-snug">
          <button
            type="button"
            onClick={() => onSelect(tip)}
            className="text-left text-[var(--text-primary)] hover:text-[var(--primary)] transition-colors focus-visible:outline-none focus-visible:underline"
          >
            {tip.title || 'Plant care tip'}
          </button>
        </h3>

        <p
          onClick={() => onSelect(tip)}
          className="text-sm text-[#425449] leading-relaxed line-clamp-3 cursor-pointer"
        >
          {tip.tip}
        </p>

        {tip.photoUrl && (
          <button
            type="button"
            onClick={() => onSelect(tip)}
            aria-label={`View image for ${tip.title || 'tip'}`}
            className="block w-full rounded-xl overflow-hidden border border-[var(--border)] bg-[var(--surface-muted)]"
          >
            <img
              src={tip.photoUrl}
              alt={tip.title || 'Plant care tip'}
              loading="lazy"
              className="w-full h-40 object-cover"
            />
          </button>
        )}
      </div>

      <div className="mt-4 pt-3 border-t border-[var(--border)] flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onVote(tip.id, 'up')}
            aria-label={`Upvote tip (${tip.upvotes || 0})`}
            aria-pressed={tip.userVote === 'up'}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
              tip.userVote === 'up'
                ? 'bg-[var(--primary)] text-[var(--surface)]'
                : 'bg-[var(--surface-muted)] text-[#425449] hover:text-[var(--primary)] border border-[var(--border)]'
            }`}
          >
            <ThumbsUp className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{tip.upvotes || 0}</span>
          </button>

          <button
            type="button"
            onClick={() => onVote(tip.id, 'down')}
            aria-label={`Downvote tip (${tip.downvotes || 0})`}
            aria-pressed={tip.userVote === 'down'}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
              tip.userVote === 'down'
                ? 'bg-rose-700 text-white'
                : 'bg-[var(--surface-muted)] text-[#425449] hover:text-rose-700 border border-[var(--border)]'
            }`}
          >
            <ThumbsDown className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{tip.downvotes || 0}</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {isModerator && (
            <button
              type="button"
              onClick={() => onCurate(tip.id, !tip.isCurated)}
              aria-label={tip.isCurated ? 'Remove curation' : 'Curate tip'}
              title={tip.isCurated ? 'Uncurate tip' : 'Curate tip'}
              className={`p-1.5 rounded-lg transition-colors ${
                tip.isCurated
                  ? 'bg-amber-100 text-amber-900'
                  : 'text-[#5A6D57] hover:bg-[var(--warning-bg)] hover:text-amber-900'
              }`}
            >
              <Award className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}

          {canManage && (
            <>
              <button
                type="button"
                onClick={() => onEdit(tip)}
                aria-label="Edit tip"
                className="p-1.5 rounded-lg text-[#5A6D57] hover:text-[var(--primary)] hover:bg-[var(--surface-muted)]"
              >
                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirm('Delete this tip?')) onDelete(tip.id);
                }}
                aria-label="Delete tip"
                className="p-1.5 rounded-lg text-[#5A6D57] hover:text-rose-700 hover:bg-rose-50"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </>
          )}

          <div className="flex items-center gap-1.5 pl-1">
            <MemberAvatar name={tip.userName || 'Gardener'} size="sm" />
            <div className="text-right hidden sm:block">
              <p className="text-[11px] font-semibold text-[var(--text-primary)] leading-none">
                {tip.userName || 'Gardener'}
              </p>
              <p className="text-[10px] text-[#5A6D57] mt-0.5">
                {formatDate(tip.createdAt)}
                {tip.editedAt ? ' (edited)' : ''}
              </p>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
};
