import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, ShieldCheck, CheckCircle2, AlertTriangle } from 'lucide-react';

interface CommunityGuidelinesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const PLAIN_GUIDELINES = [
  {
    title: '1. Be respectful and welcoming',
    description:
      'Treat beginners and experienced growers alike with kindness. Constructive feedback helps everyone learn.',
  },
  {
    title: '2. Share genuine gardening experiences',
    description:
      'Post real photos and honest observations from your own plants so others can rely on what works.',
  },
  {
    title: '3. Avoid dangerous or misleading plant-care advice',
    description:
      'Be careful with chemical treatments or pet-toxic plants. When unsure, ask a question rather than guessing.',
  },
  {
    title: '4. Respect intellectual property and image ownership',
    description:
      'Only upload photos you took yourself or have permission to share.',
  },
  {
    title: '5. Avoid spam and commercial abuse',
    description:
      'Do not post unsolicited promotions, affiliate links, or repetitive advertisements.',
  },
  {
    title: '6. Respect member privacy',
    description:
      'Do not share personal contact details, private addresses, or another person’s private information.',
  },
  {
    title: '7. Report inappropriate content & request removal',
    description:
      'If you see spam, harassment, or harmful advice, use the Report button so moderators can review it. For urgent privacy or copyright removal requests, email grievance@folicue.com.',
  },
];

export const CommunityGuidelinesModal: React.FC<CommunityGuidelinesModalProps> = ({
  isOpen,
  onClose,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#202B26]/50 backdrop-blur-xs">
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="guidelines-dialog-title"
          initial={{ opacity: 0, scale: 0.97, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.97, y: 8 }}
          className="w-full max-w-2xl bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-6 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        >
          <div className="flex items-center justify-between pb-4 border-b border-[var(--border)]">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h2 id="guidelines-dialog-title" className="text-lg font-bold text-[var(--text-primary)]">
                  Folicue Community Guidelines
                </h2>
                <p className="text-xs text-[#5A6D57]">
                  Simple expectations for a helpful gardening space
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close guidelines"
              className="p-2 rounded-lg text-[#5A6D57] hover:text-[var(--text-primary)] hover:bg-[var(--surface-muted)]"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto py-5 space-y-3 pr-1">
            {PLAIN_GUIDELINES.map((item) => (
              <div
                key={item.title}
                className="p-3.5 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] flex items-start gap-3"
              >
                <CheckCircle2 className="w-4 h-4 text-[var(--primary)] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">{item.title}</h3>
                  <p className="text-xs text-[#425449] mt-0.5 leading-relaxed">{item.description}</p>
                </div>
              </div>
            ))}

            <div className="p-4 rounded-xl bg-[var(--warning-bg)] border border-amber-300 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-800 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h3 className="text-xs font-bold text-amber-900 uppercase tracking-wide">
                  How Moderation Works
                </h3>
                <p className="text-xs text-amber-900 mt-1 leading-relaxed">
                  Reported posts and comments are reviewed by community moderators, who may hide or remove content that violates these guidelines.
                </p>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-[var(--border)] flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl bg-[var(--primary)] hover:bg-[#213712] text-[var(--surface)] font-semibold text-xs sm:text-sm transition-colors"
            >
              Close
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
