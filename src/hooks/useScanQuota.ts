import { useState, useEffect, useCallback } from 'react';
import { useAuth } from './useAuth';
import { useSubscription } from './useSubscription';
import { getUserScanQuota, saveUserScanQuota } from '../services/firebase';

export const FREE_MONTHLY_SCANS = 5;
export const PRO_MONTHLY_SCANS = 30;

interface StoredScanQuota {
  month: string;
  count: number;
}

const cloudQuotaFetchCache = new Map<string, Promise<number | null>>();

function getCurrentMonthKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

function getNextMonthResetLabel(date = new Date()): string {
  const nextMonth = new Date(date.getFullYear(), date.getMonth() + 1, 1);
  return nextMonth.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function getStorageKey(uid?: string): string {
  return `folicue_scan_quota_${uid || 'guest'}`;
}

function getLegacyStorageKey(uid?: string): string {
  return `floravia_scan_quota_${uid || 'guest'}`;
}

function readStoredCount(uid?: string): number {
  const currentMonth = getCurrentMonthKey();
  const key = getStorageKey(uid);

  try {
    let raw = localStorage.getItem(key);
    if (!raw) {
      const legacyRaw = localStorage.getItem(getLegacyStorageKey(uid));
      if (legacyRaw) {
        raw = legacyRaw;
        localStorage.setItem(key, legacyRaw);
        localStorage.removeItem(getLegacyStorageKey(uid));
      }
    }
    if (!raw) return 0;
    const parsed: Partial<StoredScanQuota> = JSON.parse(raw);
    if (parsed.month === currentMonth && typeof parsed.count === 'number' && parsed.count >= 0) {
      return parsed.count;
    }
    // New month: reset stored count
    localStorage.setItem(key, JSON.stringify({ month: currentMonth, count: 0 }));
    return 0;
  } catch {
    return 0;
  }
}

export function useScanQuota() {
  const { user } = useAuth();
  const { isPro } = useSubscription();
  const uid = user?.uid;

  const [used, setUsed] = useState<number>(() => readStoredCount(uid));

  const syncFromStorage = useCallback(() => {
    setUsed(readStoredCount(uid));
  }, [uid]);

  useEffect(() => {
    syncFromStorage();

    window.addEventListener('folicue_scan_quota_changed', syncFromStorage);
    window.addEventListener('storage', syncFromStorage);
    return () => {
      window.removeEventListener('folicue_scan_quota_changed', syncFromStorage);
      window.removeEventListener('storage', syncFromStorage);
    };
  }, [syncFromStorage]);

  useEffect(() => {
    if (!uid) return;
    let cancelled = false;
    const currentMonth = getCurrentMonthKey();

    let fetchPromise = cloudQuotaFetchCache.get(`${uid}:${currentMonth}`);
    if (!fetchPromise) {
      fetchPromise = (async () => {
        try {
          if (user && typeof user.getIdToken === 'function') {
            const token = await user.getIdToken();
            const res = await fetch('/api/gemini/quota', {
              headers: { Authorization: `Bearer ${token}` },
            });
            if (res.ok) {
              const serverQuota = await res.json();
              if (serverQuota && serverQuota.month === currentMonth && typeof serverQuota.used === 'number') {
                return serverQuota.used as number;
              }
            }
          }
        } catch {
          // Fallback to Firestore client read below
        }

        const cloudQuota = await getUserScanQuota(uid);
        if (cloudQuota && cloudQuota.month === currentMonth) {
          return cloudQuota.count;
        }
        return null;
      })();
      cloudQuotaFetchCache.set(`${uid}:${currentMonth}`, fetchPromise);
    }

    fetchPromise.then((cloudCount) => {
      if (cancelled) return;
      const localCount = readStoredCount(uid);

      if (cloudCount !== null) {
        if (cloudCount !== localCount) {
          const authoritative = Math.max(cloudCount, localCount);
          try {
            localStorage.setItem(
              getStorageKey(uid),
              JSON.stringify({ month: currentMonth, count: authoritative })
            );
          } catch {
            // ignore storage errors
          }
          if (authoritative > cloudCount) {
            void saveUserScanQuota(currentMonth, authoritative);
          }
          setUsed(authoritative);
          window.dispatchEvent(new CustomEvent('folicue_scan_quota_changed'));
        }
      } else if (localCount > 0) {
        // First sync from local to cloud if Firestore has no record for this month yet
        void saveUserScanQuota(currentMonth, localCount);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [uid]);

  const limit = isPro ? PRO_MONTHLY_SCANS : FREE_MONTHLY_SCANS;
  const remaining = Math.max(0, limit - used);
  const canScan = remaining > 0;
  const nextResetDate = getNextMonthResetLabel();

  const consumeScan = useCallback(() => {
    const currentMonth = getCurrentMonthKey();
    const key = getStorageKey(uid);
    const currentCount = readStoredCount(uid);
    const nextCount = currentCount + 1;

    try {
      localStorage.setItem(key, JSON.stringify({ month: currentMonth, count: nextCount }));
    } catch {
      // ignore storage errors
    }

    if (uid) {
      cloudQuotaFetchCache.set(`${uid}:${currentMonth}`, Promise.resolve(nextCount));
      void saveUserScanQuota(currentMonth, nextCount);
    }

    setUsed(nextCount);
    window.dispatchEvent(new CustomEvent('floravia_scan_quota_changed'));
  }, [uid]);

  return {
    used,
    limit,
    remaining,
    canScan,
    isPro,
    nextResetDate,
    consumeScan,
  };
}
