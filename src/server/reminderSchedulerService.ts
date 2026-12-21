import crypto from 'node:crypto';
import type express from 'express';
import { firebaseAdmin } from '../services/firebase-admin';

export const REMINDER_DELIVERIES_COLLECTION = 'reminderDeliveries';
export const DEFAULT_REMINDER_TIME = '09:00';
export const DEFAULT_TIMEZONE = 'UTC';
export const MAX_DELIVERY_ATTEMPTS = 5;
export const PROCESSING_LEASE_MS = 5 * 60 * 1000; // 5 minutes
export const MISSED_WINDOW_GRACE_MS = 24 * 60 * 60 * 1000; // 24 hours

export class ReminderSchedulerError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, statusCode = 500, code = 'REMINDER_SCHEDULER_ERROR') {
    super(message);
    this.name = 'ReminderSchedulerError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface ProcessRemindersResult {
  processed: number;
  delivered: number;
  deferred: number;
  skipped: number;
  failed: number;
  deadLettered: number;
  alreadyClaimed: number;
}

function timingSafeSecretEquals(provided: string, expected: string): boolean {
  const providedBuf = Buffer.from(provided, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (providedBuf.length === 0 || providedBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

/**
 * Authenticates external scheduler invocations (e.g. Google Cloud Scheduler).
 * Accepts `x-scheduler-secret` or `Authorization: Bearer <SCHEDULER_SECRET>`.
 * Fails closed with 503 if SCHEDULER_SECRET is not configured, and 401 if invalid/missing.
 */
export function verifySchedulerRequest(req: express.Request): void {
  const configuredSecret = process.env.SCHEDULER_SECRET?.trim();
  if (!configuredSecret) {
    throw new ReminderSchedulerError(
      'Reminder scheduler secret is not configured on the server.',
      503,
      'SCHEDULER_NOT_CONFIGURED'
    );
  }

  const headerSecret =
    typeof req.headers['x-scheduler-secret'] === 'string'
      ? req.headers['x-scheduler-secret'].trim()
      : '';
  const authHeader =
    typeof req.headers.authorization === 'string'
      ? req.headers.authorization.trim()
      : '';
  const bearerSecret = authHeader.startsWith('Bearer ')
    ? authHeader.slice('Bearer '.length).trim()
    : '';

  const provided = headerSecret || bearerSecret;
  if (!provided || !timingSafeSecretEquals(provided, configuredSecret)) {
    throw new ReminderSchedulerError(
      'Unauthorized scheduler invocation.',
      401,
      'SCHEDULER_UNAUTHORIZED'
    );
  }
}

function isValidTimeZone(tz: string): boolean {
  try {
    Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function normalizeTimeZone(raw: unknown): string {
  if (typeof raw === 'string' && raw.trim() && isValidTimeZone(raw.trim())) {
    return raw.trim();
  }
  return DEFAULT_TIMEZONE;
}

function parseReminderMinutes(raw: unknown): number {
  const str = typeof raw === 'string' ? raw.trim() : '';
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(str);
  if (!match) {
    return 9 * 60; // 09:00 default
  }
  return Number(match[1]) * 60 + Number(match[2]);
}

function getLocalDateAndMinutes(date: Date, timeZone: string): { dateKey: string; minutes: number } {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const partMap: Record<string, string> = {};
  for (const p of parts) {
    partMap[p.type] = p.value;
  }
  const rawHour = Number(partMap.hour ?? '0');
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(partMap.minute ?? '0');
  const dateKey = `${partMap.year}-${partMap.month}-${partMap.day}`;
  return { dateKey, minutes: hour * 60 + minute };
}

function toJsDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof (value as any).toDate === 'function') {
    const d = (value as any).toDate();
    return d instanceof Date && !Number.isNaN(d.getTime()) ? d : null;
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

/**
 * Determines whether a due reminder is eligible to deliver right now given the user's
 * local timezone and preferredReminderTime.
 * Missed scheduling windows (previous local day or >= 24h overdue) always deliver immediately
 * so reminders are never lost after scheduler outages or skipped runs.
 */
export function isEligibleInUserWindow(params: {
  now: Date;
  dueDate: Date;
  timeZone?: unknown;
  preferredReminderTime?: unknown;
}): boolean {
  const { now, dueDate } = params;
  if (now.getTime() < dueDate.getTime()) {
    return false;
  }

  // Missed scheduling window: overdue by >= 24h or from an earlier local calendar day.
  if (now.getTime() - dueDate.getTime() >= MISSED_WINDOW_GRACE_MS) {
    return true;
  }

  const tz = normalizeTimeZone(params.timeZone);
  const localNow = getLocalDateAndMinutes(now, tz);
  const localDue = getLocalDateAndMinutes(dueDate, tz);
  if (localNow.dateKey > localDue.dateKey) {
    return true;
  }

  const preferredMinutes = parseReminderMinutes(params.preferredReminderTime);
  return localNow.minutes >= preferredMinutes;
}

function computeRetryDelayMs(attempts: number): number {
  const baseMs = 5 * 60 * 1000; // 5 minutes
  const maxMs = 60 * 60 * 1000; // 60 minutes
  return Math.min(maxMs, baseMs * Math.pow(2, Math.max(0, attempts - 1)));
}

/**
 * Processes due reminders safely and idempotently across concurrent or repeated
 * external scheduler invocations using durable `reminderDeliveries/{reminderId}` claims.
 */
export async function processDueReminders(options?: {
  now?: Date;
  maxBatch?: number;
}): Promise<ProcessRemindersResult> {
  const db = firebaseAdmin?.adminDb;
  const messaging = firebaseAdmin?.adminMessaging;
  if (!db) {
    throw new ReminderSchedulerError(
      'Database service is unavailable. Cannot process reminders.',
      503,
      'FIRESTORE_UNAVAILABLE'
    );
  }

  const now = options?.now ?? new Date();
  const nowMs = now.getTime();
  const nowIso = now.toISOString();
  const maxBatch = Math.min(Math.max(1, options?.maxBatch ?? 100), 250);

  const result: ProcessRemindersResult = {
    processed: 0,
    delivered: 0,
    deferred: 0,
    skipped: 0,
    failed: 0,
    deadLettered: 0,
    alreadyClaimed: 0,
  };

  const snapshot = await db
    .collection('reminders')
    .where('dueDate', '<=', now)
    .where('notified', '==', false)
    .limit(maxBatch)
    .get();

  if (snapshot.empty) {
    return result;
  }

  for (const doc of snapshot.docs) {
    const reminderId = doc.id;
    const reminderData = doc.data() || {};
    const userId = typeof reminderData.userId === 'string' ? reminderData.userId : '';
    const plantId = typeof reminderData.plantId === 'string' ? reminderData.plantId : '';
    const type = typeof reminderData.type === 'string' ? reminderData.type : 'care for';
    const dueDate = toJsDate(reminderData.dueDate) ?? now;

    if (!userId) {
      continue;
    }

    const deliveryRef = db.collection(REMINDER_DELIVERIES_COLLECTION).doc(reminderId);

    // Atomically claim this reminder so concurrent scheduler runs cannot double-send.
    const claim = await db.runTransaction(async (tx) => {
      const existingSnap = await tx.get(deliveryRef);
      const existing = existingSnap.exists ? existingSnap.data() : undefined;

      if (existing) {
        const status = existing.status;
        if (
          status === 'delivered' ||
          status === 'skipped_no_token' ||
          status === 'skipped_invalid_token' ||
          status === 'dead_letter'
        ) {
          return { claimed: false, attempts: Number(existing.attempts || 0) };
        }

        if (status === 'processing') {
          const leaseExpiresAt = toJsDate(existing.leaseExpiresAt)?.getTime() ?? 0;
          if (leaseExpiresAt > nowMs) {
            return { claimed: false, attempts: Number(existing.attempts || 0) };
          }
        }

        if (status === 'failed') {
          const nextRetryAt = toJsDate(existing.nextRetryAt)?.getTime() ?? 0;
          if (nextRetryAt > nowMs) {
            return { claimed: false, attempts: Number(existing.attempts || 0) };
          }
        }

        const attempts = Number(existing.attempts || 0) + 1;
        tx.set(
          deliveryRef,
          {
            reminderId,
            userId,
            plantId,
            type,
            status: 'processing',
            attempts,
            claimedAt: nowIso,
            leaseExpiresAt: new Date(nowMs + PROCESSING_LEASE_MS).toISOString(),
            updatedAt: nowIso,
          },
          { merge: true }
        );
        return { claimed: true, attempts };
      }

      tx.set(deliveryRef, {
        reminderId,
        userId,
        plantId,
        type,
        status: 'processing',
        attempts: 1,
        claimedAt: nowIso,
        leaseExpiresAt: new Date(nowMs + PROCESSING_LEASE_MS).toISOString(),
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      return { claimed: true, attempts: 1 };
    });

    if (!claim.claimed) {
      result.alreadyClaimed += 1;
      continue;
    }

    result.processed += 1;

    try {
      const userDoc = await db.collection('users').doc(userId).get();
      const userData = userDoc.exists ? userDoc.data() : undefined;

      // Respect user timezone and preferredReminderTime unless this is a missed scheduling window.
      if (
        !isEligibleInUserWindow({
          now,
          dueDate,
          timeZone: userData?.timezone,
          preferredReminderTime: userData?.preferredReminderTime ?? DEFAULT_REMINDER_TIME,
        })
      ) {
        await deliveryRef.set(
          {
            status: 'deferred',
            attempts: Math.max(0, claim.attempts - 1),
            leaseExpiresAt: null,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        );
        result.deferred += 1;
        continue;
      }

      const fcmToken =
        typeof userData?.fcmToken === 'string' && userData.fcmToken.trim()
          ? userData.fcmToken.trim()
          : '';

      if (!fcmToken) {
        await db.runTransaction(async (tx) => {
          tx.set(
            deliveryRef,
            {
              status: 'skipped_no_token',
              completedAt: new Date().toISOString(),
              leaseExpiresAt: null,
              updatedAt: new Date().toISOString(),
            },
            { merge: true }
          );
          tx.update(doc.ref, { notified: true, notifiedAt: new Date().toISOString() });
        });
        result.skipped += 1;
        continue;
      }

      if (!messaging || typeof messaging.send !== 'function') {
        throw new ReminderSchedulerError(
          'Firebase Cloud Messaging is unavailable.',
          503,
          'MESSAGING_UNAVAILABLE'
        );
      }

      const plantDoc = plantId ? await db.collection('plants').doc(plantId).get() : null;
      const plantName = (plantDoc && plantDoc.exists && plantDoc.data()?.name) || 'Your plant';

      const messageId = await messaging.send({
        token: fcmToken,
        notification: {
          title: 'Plant Care Reminder 🌿',
          body: `It's time to ${type} ${plantName}! 🌱`,
        },
        data: {
          reminderId,
          plantId,
          type,
        },
        webpush: {
          headers: {
            Urgency: 'normal',
          },
          notification: {
            tag: `folicue-reminder-${reminderId}`,
            renotify: false,
          },
          fcmOptions: {
            link: process.env.APP_URL || 'http://localhost:3000',
          },
        },
      });

      const deliveredAt = new Date().toISOString();
      await db.runTransaction(async (tx) => {
        tx.set(
          deliveryRef,
          {
            status: 'delivered',
            messageId: typeof messageId === 'string' ? messageId : null,
            deliveredAt,
            completedAt: deliveredAt,
            leaseExpiresAt: null,
            lastError: null,
            updatedAt: deliveredAt,
          },
          { merge: true }
        );
        tx.update(doc.ref, { notified: true, notifiedAt: deliveredAt });
      });
      result.delivered += 1;
    } catch (err: any) {
      const errorCode = err?.errorInfo?.code || err?.code || '';
      const safeErrorMsg = err instanceof Error ? err.message : String(err);

      if (
        errorCode === 'messaging/registration-token-not-registered' ||
        errorCode === 'messaging/invalid-registration-token'
      ) {
        const completedAt = new Date().toISOString();
        await db.runTransaction(async (tx) => {
          tx.update(db.collection('users').doc(userId), { fcmToken: null });
          tx.set(
            deliveryRef,
            {
              status: 'skipped_invalid_token',
              lastError: errorCode,
              completedAt,
              leaseExpiresAt: null,
              updatedAt: completedAt,
            },
            { merge: true }
          );
          tx.update(doc.ref, { notified: true, notifiedAt: completedAt });
        });
        result.skipped += 1;
        continue;
      }

      console.error('[reminderScheduler] Reminder delivery failed:', {
        reminderId,
        userId,
        attempt: claim.attempts,
        error: safeErrorMsg,
      });

      const exhausted = claim.attempts >= MAX_DELIVERY_ATTEMPTS;
      const nextRetryAt = exhausted
        ? null
        : new Date(nowMs + computeRetryDelayMs(claim.attempts)).toISOString();

      await deliveryRef.set(
        {
          status: exhausted ? 'dead_letter' : 'failed',
          lastError: safeErrorMsg,
          nextRetryAt,
          leaseExpiresAt: null,
          updatedAt: nowIso,
        },
        { merge: true }
      );

      if (exhausted) {
        result.deadLettered += 1;
      } else {
        result.failed += 1;
      }
    }
  }

  return result;
}
