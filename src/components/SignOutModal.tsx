import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { LogOut, X } from 'lucide-react';

interface SignOutModalProps {
  isOpen: boolean;
  userEmail?: string | null;
  isSigningOut?: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

const EASE_EDITORIAL = [0.22, 1, 0.36, 1] as const;

export const SignOutModal: React.FC<SignOutModalProps> = ({
  isOpen,
  userEmail,
  isSigningOut = false,
  onClose,
  onConfirm,
}) => {
  const initial = (userEmail?.trim()?.[0] || 'F').toUpperCase();

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="signout-modal-title"
        >
          {/* Editorial backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24, ease: EASE_EDITORIAL }}
            onClick={isSigningOut ? undefined : onClose}
            className="fixed inset-0 bg-[#18261B]/35 backdrop-blur-[4px]"
          />

          {/* Centered Botanical Editorial Card */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.26, ease: EASE_EDITORIAL }}
            className="relative z-10 w-full max-w-[400px] rounded-[24px] bg-[#FAF9F6] border border-[rgba(24,38,27,0.1)] p-7 shadow-[0_24px_64px_rgba(24,38,27,0.16)] font-ui"
          >
            {/* Top Kicker + Close */}
            <div className="flex items-center justify-between mb-5">
              <div className="inline-flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#2D5A3C]" />
                <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#5C695F]">
                  Account Session
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                disabled={isSigningOut}
                aria-label="Close sign out dialog"
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#5C695F] hover:text-[#18261B] hover:bg-[#F4F2EC] transition-colors cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Editorial Headline */}
            <h3
              id="signout-modal-title"
              className="font-display text-[30px] leading-[1.08] tracking-[-0.02em] text-[#18261B]"
            >
              Signing out for now?
            </h3>
            <p className="mt-2.5 text-[14px] leading-[1.6] text-[#5C695F]">
              Your saved plants, diagnostics, and care reminders remain safely synced to your garden.
            </p>

            {/* Account Summary Pill */}
            {userEmail && (
              <div className="mt-5 rounded-2xl bg-[#F4F2EC] border border-[rgba(24,38,27,0.08)] px-4 py-3 flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-[#18261B] text-[#FAF9F6] font-semibold text-sm flex items-center justify-center shrink-0">
                  {initial}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-semibold text-[#18261B] truncate">
                    {userEmail}
                  </div>
                  <div className="font-mono text-[10.5px] text-[#2D5A3C] mt-0.5">
                    Cloud garden synchronized
                  </div>
                </div>
              </div>
            )}

            {/* Pill Actions */}
            <div className="mt-6 pt-5 border-t border-[rgba(24,38,27,0.08)] flex items-center justify-end gap-2.5">
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={onClose}
                disabled={isSigningOut}
                className="px-5 py-2.5 rounded-full bg-[#F4F2EC] hover:bg-[#E8EFE9] text-[#18261B] border border-[rgba(24,38,27,0.08)] text-[13px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                Stay signed in
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={onConfirm}
                disabled={isSigningOut}
                className="px-5 py-2.5 rounded-full bg-[#18261B] hover:bg-[#2D5A3C] text-[#FAF9F6] text-[13px] font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-65"
              >
                {isSigningOut ? (
                  <>
                    <span className="w-2 h-2 rounded-full bg-[#74B487] animate-pulse" />
                    <span>Signing out...</span>
                  </>
                ) : (
                  <>
                    <span>Sign out</span>
                    <LogOut className="w-3.5 h-3.5" />
                  </>
                )}
              </motion.button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
