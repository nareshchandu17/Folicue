import React, { useState, useEffect, useCallback } from 'react';
import { Cookie } from 'lucide-react';

export type CookieConsentLevel = 'essential' | 'all' | null;

const STORAGE_KEY = 'folicue_cookie_consent';

export function readCookieConsent(): CookieConsentLevel {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.localStorage.getItem(STORAGE_KEY);
    if (val === 'essential' || val === 'all') return val;
  } catch {
    // ignore storage errors
  }
  return null;
}

export function useCookieConsent() {
  const [consent, setConsent] = useState<CookieConsentLevel>(() => readCookieConsent());
  const [isBannerOpen, setIsBannerOpen] = useState<boolean>(() => readCookieConsent() === null);

  useEffect(() => {
    const sync = () => setConsent(readCookieConsent());
    window.addEventListener('folicue:cookie-consent', sync);
    return () => window.removeEventListener('folicue:cookie-consent', sync);
  }, []);

  const updateConsent = useCallback((level: 'essential' | 'all') => {
    try {
      window.localStorage.setItem(STORAGE_KEY, level);
    } catch {
      // ignore
    }
    setConsent(level);
    setIsBannerOpen(false);
    window.dispatchEvent(new Event('folicue:cookie-consent'));
  }, []);

  const reopenBanner = useCallback(() => {
    setIsBannerOpen(true);
  }, []);

  return { consent, isBannerOpen, updateConsent, reopenBanner };
}

interface CookieConsentBannerProps {
  isOpen: boolean;
  onAcceptAll: () => void;
  onEssentialOnly: () => void;
  onOpenPolicy: () => void;
}

export const CookieConsentBanner: React.FC<CookieConsentBannerProps> = ({
  isOpen,
  onAcceptAll,
  onEssentialOnly,
  onOpenPolicy,
}) => {
  if (!isOpen) return null;

  return (
    <aside
      role="dialog"
      aria-label="Cookie and storage preferences"
      className="fixed bottom-4 left-4 right-4 sm:left-6 sm:right-auto sm:max-w-md z-50 bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-5 shadow-lg space-y-3"
    >
      <div className="flex items-start gap-3">
        <span className="w-8 h-8 rounded-full bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center shrink-0 mt-0.5">
          <Cookie className="w-4 h-4" aria-hidden="true" />
        </span>
        <div className="space-y-1">
          <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
            Storage &amp; Cookie Preferences
          </h2>
          <p className="font-ui text-xs text-[var(--text-secondary)] leading-relaxed">
            Folicue uses essential browser storage for sign-in sessions and optional aggregated analytics to improve
            performance. We never use advertising trackers.{' '}
            <button
              type="button"
              onClick={onOpenPolicy}
              className="text-[var(--primary)] font-semibold underline hover:opacity-80 cursor-pointer"
            >
              Read Cookie Policy
            </button>
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2.5 pt-1">
        <button
          type="button"
          onClick={onEssentialOnly}
          className="flex-1 py-2.5 px-4 rounded-full border border-[var(--border)] bg-[var(--surface-muted)] hover:bg-[var(--primary-soft)]/50 text-[var(--text-primary)] text-xs font-semibold transition-colors cursor-pointer"
        >
          Essential Only
        </button>
        <button
          type="button"
          onClick={onAcceptAll}
          className="flex-1 py-2.5 px-4 rounded-full bg-[var(--primary)] hover:opacity-90 text-[var(--surface)] text-xs font-semibold transition-opacity cursor-pointer"
        >
          Accept All
        </button>
      </div>
    </aside>
  );
};
