import React, { useState, useEffect } from 'react';
import { 
  Mail, 
  RefreshCw, 
  CheckCircle2, 
  AlertCircle, 
  Loader2, 
  ShieldCheck, 
  LogOut, 
  Sprout,
  Sparkles
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useAuth } from '../hooks/useAuth';

interface EmailVerificationGateProps {
  featureName?: string;
  onVerified?: () => void;
}

export const EmailVerificationGate: React.FC<EmailVerificationGateProps> = ({
  featureName = 'My Garden',
  onVerified
}) => {
  const { user, reloadUser, resendVerification, signOut } = useAuth();
  const [isChecking, setIsChecking] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [justVerified, setJustVerified] = useState(false);

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (cooldown > 0) {
      timer = setTimeout(() => setCooldown(c => c - 1), 1000);
    }
    return () => clearTimeout(timer);
  }, [cooldown]);

  const handleCheckStatus = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsChecking(true);

    try {
      const verified = await reloadUser();
      if (verified) {
        setJustVerified(true);
        setSuccessMsg("Email verified successfully! Unlocking your cloud database...");
        setTimeout(() => {
          onVerified?.();
        }, 1200);
      } else {
        setErrorMsg("Email not verified yet. Please click the link sent to your email inbox, then check again.");
      }
    } catch (err: any) {
      setErrorMsg("Failed to check status. Please check your internet connection.");
    } finally {
      setIsChecking(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setResending(true);

    try {
      await resendVerification();
      setCooldown(60);
      setSuccessMsg(`Verification email resent to ${user?.email}. Please check your inbox and spam folder.`);
    } catch (err: any) {
      setErrorMsg("Could not resend email. Please try again in a few minutes.");
    } finally {
      setResending(false);
    }
  };

  if (!user) return null;

  return (
    <div className="max-w-xl mx-auto p-4 md:p-8">
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-[var(--surface)]/90 border border-[var(--primary)]/25 rounded-3xl p-6 md:p-8 text-center space-y-6 shadow-2xl relative overflow-hidden backdrop-blur-xl"
      >
        {/* Glow accents */}
        <div className="absolute -top-16 -right-16 w-36 h-36 bg-[var(--primary-soft)] rounded-full blur-2xl pointer-events-none" />
        <div className="absolute -bottom-16 -left-16 w-36 h-36 bg-[var(--accent)]/70 rounded-full blur-2xl pointer-events-none" />

        {/* Botanical Icon */}
        <div className="w-16 h-16 rounded-2xl bg-[var(--surface-muted)] border border-[var(--primary)]/25 flex items-center justify-center text-[var(--primary)] mx-auto shadow-[var(--shadow)]">
          {justVerified ? (
            <CheckCircle2 className="w-8 h-8 text-[var(--primary)] animate-bounce" />
          ) : (
            <Mail className="w-8 h-8 text-[var(--primary)] animate-pulse" />
          )}
        </div>

        {/* Titles */}
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--surface-muted)] border border-[var(--primary)]/25 text-[11px] font-bold text-[var(--primary)] uppercase tracking-widest">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Email Verification Required</span>
          </div>
          <h2 className="text-xl md:text-2xl font-bold text-[var(--text-primary)] tracking-tight">
            Check Your Email to Enter {featureName}
          </h2>
          <p className="text-xs md:text-sm text-[#425449] max-w-md mx-auto leading-relaxed">
            We sent a verification link to <strong className="text-teal-700 font-mono">{user.email}</strong>. Please confirm your email address to unlock your cloud garden, telemetry logs, and plant reminders.
          </p>
        </div>

        {/* Dynamic Alerts */}
        <AnimatePresence mode="wait">
          {errorMsg && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-start gap-2.5 text-left"
            >
              <AlertCircle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </motion.div>
          )}

          {successMsg && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="p-3.5 bg-[var(--surface-muted)] border border-[var(--primary)]/25 rounded-xl text-xs text-[var(--primary)] flex items-start gap-2.5 text-left"
            >
              <CheckCircle2 className="w-4 h-4 text-[var(--primary)] shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Action Buttons */}
        <div className="space-y-3 pt-2 max-w-sm mx-auto">
          <button
            type="button"
            onClick={handleCheckStatus}
            disabled={isChecking || justVerified}
            className="w-full py-3.5 px-5 rounded-xl bg-[var(--primary)] hover:bg-[#213712] text-[var(--surface)] font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-[var(--shadow)] hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
          >
            {isChecking ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Verifying Status...</span>
              </>
            ) : justVerified ? (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>Verified! Loading Garden...</span>
              </>
            ) : (
              <>
                <RefreshCw className="w-4 h-4" />
                <span>I've Clicked the Link • Enter Garden</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleResend}
            disabled={resending || cooldown > 0}
            className="w-full py-2.5 px-4 rounded-xl bg-[var(--surface)] hover:bg-[var(--primary-soft)]/50 border border-[var(--border)] text-[var(--primary)] font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
          >
            {resending ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Mail className="w-3.5 h-3.5 text-[var(--primary)]" />
            )}
            <span>
              {cooldown > 0 ? `Resend Link (${cooldown}s)` : 'Resend Verification Email'}
            </span>
          </button>
        </div>

        {/* Footer info & sign out */}
        <div className="pt-4 border-t border-[var(--border)] flex items-center justify-between text-xs text-[#5A6D57]">
          <span className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--primary)]" />
            Automatic refresh on tab focus
          </span>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('folicue_request_signout'))}
            className="text-rose-700 hover:text-rose-700 font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </motion.div>
    </div>
  );
};
