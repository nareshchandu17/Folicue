import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  ShieldAlert,
  CheckCircle2,
  EyeOff,
  Trash2,
  Loader2,
  RefreshCw,
  ExternalLink,
  AlertCircle,
} from 'lucide-react';
import type { ForumReport } from '../../types/forum';

interface CommunityModerationProps {
  isOpen: boolean;
  onClose: () => void;
  reports: ForumReport[];
  isLoading: boolean;
  onActionReport: (
    reportId: string,
    action: 'reviewed' | 'dismissed' | 'actioned',
    moderationAction?: 'none' | 'hide' | 'delete'
  ) => Promise<void>;
  onRefresh: () => void;
  onViewPost: (postId: string) => void;
}

export const CommunityModeration: React.FC<CommunityModerationProps> = ({
  isOpen,
  onClose,
  reports,
  isLoading,
  onActionReport,
  onRefresh,
  onViewPost,
}) => {
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !processingId) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, processingId, onClose]);

  if (!isOpen) return null;

  const handleAction = async (
    report: ForumReport,
    status: 'dismissed' | 'actioned',
    moderationAction: 'none' | 'hide' | 'delete'
  ) => {
    if (!report.id || processingId) return;
    if (
      moderationAction === 'delete' &&
      !confirm(`Permanently remove this ${report.targetType}? This action will be logged.`)
    ) {
      return;
    }

    setProcessingId(report.id);
    setError(null);
    try {
      await onActionReport(report.id, status, moderationAction);
    } catch (err: any) {
      setError(err?.message || 'Failed to process moderation action.');
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#202B26]/55 backdrop-blur-xs">
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="moderation-dialog-title"
          initial={{ opacity: 0, scale: 0.97, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.97, y: 8 }}
          className="w-full max-w-3xl bg-[var(--surface)] border border-[var(--border)] rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border)] bg-[var(--surface-muted)]">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[var(--warning-bg)] border border-amber-300 text-amber-800 flex items-center justify-center">
                <ShieldAlert className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h2 id="moderation-dialog-title" className="text-lg font-bold text-[var(--text-primary)]">
                  Moderation Queue
                </h2>
                <p className="text-xs text-[#5A6D57]">
                  Review reported posts and comments ({reports.length} pending)
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onRefresh}
                disabled={isLoading}
                aria-label="Refresh reports"
                className="p-2 rounded-lg text-[#5A6D57] hover:text-[var(--primary)] hover:bg-[var(--surface)]"
              >
                <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close moderation queue"
                className="p-2 rounded-lg text-[#5A6D57] hover:text-[var(--text-primary)] hover:bg-[var(--surface)]"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-5 space-y-3">
            {error && (
              <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            {isLoading ? (
              <div className="py-12 text-center space-y-2" role="status">
                <Loader2 className="w-6 h-6 animate-spin text-[var(--primary)] mx-auto" />
                <p className="text-xs text-[#5A6D57]">Loading pending reports...</p>
              </div>
            ) : reports.length === 0 ? (
              <div className="py-12 text-center space-y-2 bg-[var(--surface-muted)] rounded-2xl border border-[var(--border)]">
                <CheckCircle2 className="w-8 h-8 text-[var(--primary)] mx-auto" aria-hidden="true" />
                <h3 className="text-sm font-bold text-[var(--text-primary)]">No pending reports</h3>
                <p className="text-xs text-[#5A6D57]">All community reports have been reviewed.</p>
              </div>
            ) : (
              reports.map((report) => {
                const isBusy = processingId === report.id;
                const rawTs = report.createdAt as any;
                const createdDate = rawTs?.toDate
                  ? rawTs.toDate()
                  : typeof rawTs?._seconds === 'number'
                  ? new Date(rawTs._seconds * 1000)
                  : typeof rawTs?.seconds === 'number'
                  ? new Date(rawTs.seconds * 1000)
                  : rawTs
                  ? new Date(rawTs)
                  : null;
                const createdStr =
                  createdDate && !Number.isNaN(createdDate.getTime())
                    ? createdDate.toLocaleDateString()
                    : 'Recently';
                return (
                  <article
                    key={report.id}
                    className="p-4 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-bold uppercase">
                          {report.reason}
                        </span>
                        <span className="text-xs font-medium text-[#425449] capitalize">
                          {report.targetType} report
                        </span>
                        <span className="text-[11px] text-[#5A6D57]">• {createdStr}</span>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          onViewPost(report.postId);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline"
                      >
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Inspect in context</span>
                      </button>
                    </div>

                    {report.targetTitle && (
                      <p className="text-xs font-semibold text-[var(--text-primary)]">
                        Target: &ldquo;{report.targetTitle}&rdquo;
                      </p>
                    )}

                    {report.details && (
                      <p className="p-2.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs text-[#425449]">
                        {report.details}
                      </p>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border)] flex-wrap">
                      <span className="text-[11px] text-[#5A6D57] font-mono">
                        Status: {report.status}
                      </span>

                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleAction(report, 'dismissed', 'none')}
                          className="px-3 py-1.5 rounded-lg bg-[var(--surface)] hover:bg-[var(--border)] border border-[var(--border)] text-xs font-medium text-[#425449] disabled:opacity-50"
                        >
                          Dismiss
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleAction(report, 'actioned', 'hide')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--warning-bg)] hover:bg-amber-200/70 border border-amber-300 text-amber-900 text-xs font-semibold disabled:opacity-50"
                        >
                          <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Hide {report.targetType === 'comment' ? 'Comment' : 'Post'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleAction(report, 'actioned', 'delete')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 text-xs font-semibold disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
