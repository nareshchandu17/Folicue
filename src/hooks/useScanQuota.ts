import { useState, useEffect, useCallback } from 'react';
import { useAuth } from './useAuth';
import { useSubscription } from './useSubscription';

export const FREE_MONTHLY_SCANS = 5;
export const PRO_MONTHLY_SCANS = 25;

interface StoredScanQuota {
  month: string;
  count: number;
}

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
  return `floravia_scan_quota_${uid || 'guest'}`;
}

function readStoredCount(uid?: string): number {
  const currentMonth = getCurrentMonthKey();
  const key = getStorageKey(uid);

  try {
    const raw = localStorage.getItem(key);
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

    window.addEventListener('floravia_scan_quota_changed', syncFromStorage);
    window.addEventListener('storage', syncFromStorage);
    return () => {
      window.removeEventListener('floravia_scan_quota_changed', syncFromStorage);
      window.removeEventListener('storage', syncFromStorage);
    };
  }, [syncFromStorage]);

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
