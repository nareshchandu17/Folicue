import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, ShieldCheck, Heart, Sparkles, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { COMMUNITY_GUIDELINES } from '../../utils/moderation';

interface CommunityGuidelinesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CommunityGuidelinesModal: React.FC<CommunityGuidelinesModalProps> = ({
  isOpen,
  onClose
}) => {
  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#202B26]/45 backdrop-blur-sm">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          className="relative w-full max-w-2xl bg-[var(--surface)] border border-[var(--primary)]/25 rounded-2xl p-6 sm:p-8 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        >
          {/* Header */}
          <div className="flex items-center justify-between pb-4 border-b border-[var(--border)]">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[var(--primary-soft)]/65 border border-[var(--primary)]/25 flex items-center justify-center text-[var(--primary)]">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-[var(--text-primary)]">Floravia Botanical Sanctuary Guidelines</h3>
                <p className="text-xs text-[var(--primary)]">Fostering a positive, collaborative gardening community</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-lg text-[#5A6D57] hover:text-[var(--primary)] hover:bg-[var(--primary-soft)]/70 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Guidelines Body */}
          <div className="flex-1 overflow-y-auto py-6 space-y-4 pr-1">
            <div className="p-4 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] flex items-start gap-3">
              <Sparkles className="w-5 h-5 text-[var(--primary)] shrink-0 mt-0.5" />
              <p className="text-xs text-[#425449] leading-relaxed">
                Welcome to Floravia Community! Whether you are nurturing your first succulent or managing an orchard, our forum is a welcoming greenhouse where gardeners inspire and help one another.
              </p>
            </div>

            <div className="space-y-3">
              {COMMUNITY_GUIDELINES.map((item, i) => (
                <div 
                  key={i} 
                  className="p-4 rounded-xl bg-[var(--surface)] border border-[var(--border)] flex items-start gap-3 hover:border-[var(--primary)]/50 transition-colors"
                >
                  <div className="w-7 h-7 rounded-lg bg-[var(--primary-soft)]/65 text-[var(--primary)] flex items-center justify-center shrink-0 mt-0.5">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-[var(--text-primary)] mb-1">{item.title}</h4>
                    <p className="text-xs text-[#5A6D57] leading-relaxed">{item.description}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="p-4 rounded-xl bg-[var(--warning-bg)] border border-amber-300/80 flex items-start gap-3 mt-4">
              <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <h5 className="text-xs font-bold text-amber-700 uppercase tracking-wide">Community Moderation System</h5>
                <p className="text-xs text-amber-200/80 mt-1 leading-relaxed">
                  Our automated filter scans for toxic terminology and spam. Members can report improper posts for immediate review by botanical moderators. Content violating safety rules will be hidden or removed.
                </p>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="pt-4 border-t border-[var(--border)] flex justify-end">
            <button
              onClick={onClose}
              className="px-6 py-2.5 rounded-xl bg-[var(--primary)] hover:bg-[#213712] text-[var(--surface)] font-semibold text-sm transition-all shadow-[var(--shadow)]"
            >
              I Understand & Agree
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
