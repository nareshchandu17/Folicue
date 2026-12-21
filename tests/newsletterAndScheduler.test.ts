import http from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

process.env.NODE_ENV = 'test';

const {
  store,
  getCol,
  mockAdminDb,
  mockAdminAuth,
  mockAdminMessaging,
} = vi.hoisted(() => {
  type DocMap = Map<string, Record<string, any>>;

  const store = {
    collections: new Map<string, DocMap>(),
    failNewsletterWrite: false,
    sendCalls: [] as Array<{ token: string; notification: any }>,
    sendBehavior: null as ((payload: any) => Promise<string>) | null,
    txLocks: new Map<string, Promise<void>>(),
  };

  function getCol(name: string): DocMap {
    let m = store.collections.get(name);
    if (!m) {
      m = new Map();
      store.collections.set(name, m);
    }
    return m;
  }

  function makeDocRef(colName: string, id: string): any {
    const map = getCol(colName);
    return {
      id,
      path: `${colName}/${id}`,
      async get() {
        const data = map.get(id);
        return {
          id,
          exists: data !== undefined,
          data: () => (data ? { ...data } : undefined),
          ref: makeDocRef(colName, id),
        };
      },
      async set(data: Record<string, any>, opts?: { merge?: boolean }) {
        if (store.failNewsletterWrite && colName === 'newsletterSubscribers') {
          throw new Error('Simulated Firestore write failure');
        }
        const prev = map.get(id) || {};
        map.set(id, opts?.merge ? { ...prev, ...data } : { ...data });
      },
      async update(data: Record<string, any>) {
        if (store.failNewsletterWrite && colName === 'newsletterSubscribers') {
          throw new Error('Simulated Firestore write failure');
        }
        const prev = map.get(id);
        if (!prev) throw new Error(`Document ${colName}/${id} does not exist`);
        map.set(id, { ...prev, ...data });
      },
      async delete() {
        map.delete(id);
      },
    };
  }

  function makeQuery(
    colName: string,
    filters: Array<{ field: string; op: string; value: any }> = [],
    limitCount?: number
  ): any {
    return {
      where(field: string, op: string, value: any) {
        return makeQuery(colName, [...filters, { field, op, value }], limitCount);
      },
      limit(n: number) {
        return makeQuery(colName, filters, n);
      },
      async get() {
        const map = getCol(colName);
        let items = Array.from(map.entries())
          .map(([id, data]) => ({ id, data, ref: makeDocRef(colName, id) }))
          .filter((entry) =>
            filters.every((f) => {
              const actual = entry.data[f.field];
              if (f.op === '==') return actual === f.value;
              if (f.op === '<=') {
                const a = actual instanceof Date ? actual.getTime() : actual;
                const b = f.value instanceof Date ? f.value.getTime() : f.value;
                return a <= b;
              }
              return false;
            })
          );
        if (typeof limitCount === 'number') {
          items = items.slice(0, limitCount);
        }
        return {
          empty: items.length === 0,
          size: items.length,
          docs: items.map((item) => ({
            id: item.id,
            exists: true,
            data: () => ({ ...item.data }),
            ref: item.ref,
          })),
        };
      },
    };
  }

  // Serializes transactions per doc path so concurrent Promise.all tests model Firestore OCC atomicity.
  let txChain = Promise.resolve();
  const mockAdminDb: any = {
    collection(name: string) {
      return {
        ...makeQuery(name),
        doc(id: string) {
          return makeDocRef(name, id);
        },
      };
    },
    async runTransaction<T>(fn: (tx: any) => Promise<T>): Promise<T> {
      let release!: () => void;
      const prev = txChain;
      txChain = new Promise<void>((r) => {
        release = r;
      });
      await prev;
      try {
        const ops: Array<() => Promise<void>> = [];
        const tx = {
          async get(ref: any) {
            return ref.get();
          },
          set(ref: any, data: Record<string, any>, opts?: { merge?: boolean }) {
            ops.push(() => ref.set(data, opts));
          },
          update(ref: any, data: Record<string, any>) {
            ops.push(() => ref.update(data));
          },
          delete(ref: any) {
            ops.push(() => ref.delete());
          },
        };
        const res = await fn(tx);
        for (const op of ops) {
          await op();
        }
        return res;
      } finally {
        release();
      }
    },
  };

  const mockAdminAuth = {
    async verifyIdToken() {
      throw new Error('Invalid token');
    },
  };

  const mockAdminMessaging = {
    async send(payload: any) {
      if (store.sendBehavior) {
        return store.sendBehavior(payload);
      }
      store.sendCalls.push({ token: payload.token, notification: payload.notification });
      return `msg-${store.sendCalls.length}`;
    },
  };

  return {
    store,
    getCol,
    mockAdminDb,
    mockAdminAuth,
    mockAdminMessaging,
  };
});

vi.mock('../src/services/firebase-admin', () => ({
  firebaseAdmin: {
    adminDb: mockAdminDb,
    adminAuth: mockAdminAuth,
    adminMessaging: mockAdminMessaging,
  },
}));

vi.mock('../src/server/rateLimiter', async () => {
  const actual = await vi.importActual<typeof import('../src/server/rateLimiter')>(
    '../src/server/rateLimiter'
  );
  return {
    ...actual,
    rateLimitMutation: () => (_req: any, _res: any, next: any) => next(),
    checkAuthenticatedAccountRateLimit: async () => ({ allowed: true, retryAfterSec: 0 }),
    checkAnonymousIpRateLimit: async () => ({ allowed: true, retryAfterSec: 0 }),
  };
});

import { createApp } from '../server';
import {
  createNewsletterUnsubscribeToken,
  NewsletterTokenConfigError,
  verifyNewsletterUnsubscribeToken,
} from '../src/server/newsletterToken';
import {
  subscribeNewsletter,
  unsubscribeNewsletter,
} from '../src/server/newsletterService';
import {
  isEligibleInUserWindow,
  processDueReminders,
  REMINDER_DELIVERIES_COLLECTION,
} from '../src/server/reminderSchedulerService';

describe('Production Hardening: Newsletter Reliability & External Reminder Scheduler', () => {
  let server: http.Server;
  let baseUrl: string;
  const origNodeEnv = process.env.NODE_ENV;
  const origNewsletterSecret = process.env.NEWSLETTER_TOKEN_SECRET;
  const origSchedulerSecret = process.env.SCHEDULER_SECRET;
  const origWebhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;

  beforeEach(async () => {
    store.collections.clear();
    store.failNewsletterWrite = false;
    store.sendCalls = [];
    store.sendBehavior = null;

    process.env.NODE_ENV = 'test';
    process.env.NEWSLETTER_TOKEN_SECRET = 'test-dedicated-newsletter-secret-32b';
    process.env.SCHEDULER_SECRET = 'test-cloud-scheduler-secret-32b';

    const app = await createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as { port: number };
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterEach(async () => {
    process.env.NODE_ENV = origNodeEnv;
    if (origNewsletterSecret === undefined) delete process.env.NEWSLETTER_TOKEN_SECRET;
    else process.env.NEWSLETTER_TOKEN_SECRET = origNewsletterSecret;
    if (origSchedulerSecret === undefined) delete process.env.SCHEDULER_SECRET;
    else process.env.SCHEDULER_SECRET = origSchedulerSecret;
    if (origWebhookSecret === undefined) delete process.env.RAZORPAY_WEBHOOK_SECRET;
    else process.env.RAZORPAY_WEBHOOK_SECRET = origWebhookSecret;

    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  describe('1. Durable Newsletter Subscriptions & Production Secret', () => {
    it('persists normalized subscriptions idempotently and preserves original subscribedAt on duplicates', async () => {
      const t1 = new Date('2026-12-20T10:00:00.000Z');
      const t2 = new Date('2026-12-21T10:00:00.000Z');

      const first = await subscribeNewsletter('  Grower@Example.COM ', { now: t1 });
      expect(first).toEqual({
        email: 'grower@example.com',
        alreadySubscribed: false,
        subscribedAt: t1.toISOString(),
      });

      const dup = await subscribeNewsletter('grower@example.com', { now: t2 });
      expect(dup).toEqual({
        email: 'grower@example.com',
        alreadySubscribed: true,
        subscribedAt: t1.toISOString(),
      });

      expect(getCol('newsletterSubscribers').size).toBe(1);
      expect(getCol('newsletterSubscribers').get('grower@example.com')?.subscribed).toBe(true);

      // Unsubscribe then re-subscribe updates subscribedAt
      await unsubscribeNewsletter('GROWER@example.com', { now: t2 });
      expect(getCol('newsletterSubscribers').get('grower@example.com')?.subscribed).toBe(false);

      const t3 = new Date('2026-12-22T10:00:00.000Z');
      const resub = await subscribeNewsletter('grower@example.com', { now: t3 });
      expect(resub.alreadySubscribed).toBe(false);
      expect(resub.subscribedAt).toBe(t3.toISOString());
    });

    it('returns 503 (never 200) when Firestore persistence fails on subscribe or unsubscribe', async () => {
      store.failNewsletterWrite = true;

      const subRes = await fetch(`${baseUrl}/api/newsletter/subscribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'fail@example.com' }),
      });
      expect(subRes.status).toBe(503);
      const subBody = await subRes.json();
      expect(subBody.code).toBe('PERSISTENCE_FAILED');

      const token = createNewsletterUnsubscribeToken('fail@example.com');
      const unsubRes = await fetch(`${baseUrl}/api/newsletter/unsubscribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      expect(unsubRes.status).toBe(503);
      const unsubBody = await unsubRes.json();
      expect(unsubBody.code).toBe('PERSISTENCE_FAILED');
    });

    it('requires NEWSLETTER_TOKEN_SECRET in production and never falls back to payment secrets', async () => {
      process.env.NODE_ENV = 'production';
      delete process.env.NEWSLETTER_TOKEN_SECRET;
      process.env.RAZORPAY_WEBHOOK_SECRET = 'payment-secret-must-not-be-used';

      expect(() => createNewsletterUnsubscribeToken('prod@example.com')).toThrow(
        NewsletterTokenConfigError
      );
      expect(() => verifyNewsletterUnsubscribeToken('abc.def')).toThrow(
        NewsletterTokenConfigError
      );

      const res = await fetch(`${baseUrl}/api/newsletter/subscribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'prod@example.com' }),
      });
      expect(res.status).toBe(503);
      const body = await res.json();
      expect(body.code).toBe('NEWSLETTER_TOKEN_SECRET_MISSING');
    });

    it('GET /api/newsletter/unsubscribe renders confirmation without mutating state; POST executes unsubscribe', async () => {
      await subscribeNewsletter('reader@example.com');
      const token = createNewsletterUnsubscribeToken('reader@example.com');

      const getRes = await fetch(
        `${baseUrl}/api/newsletter/unsubscribe?token=${encodeURIComponent(token)}`
      );
      expect(getRes.status).toBe(200);
      expect(getCol('newsletterSubscribers').get('reader@example.com')?.subscribed).toBe(true);

      const badPost = await fetch(`${baseUrl}/api/newsletter/unsubscribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: `${token}tampered` }),
      });
      expect(badPost.status).toBe(400);
      expect(getCol('newsletterSubscribers').get('reader@example.com')?.subscribed).toBe(true);

      const goodPost = await fetch(`${baseUrl}/api/newsletter/unsubscribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      expect(goodPost.status).toBe(200);
      expect(getCol('newsletterSubscribers').get('reader@example.com')?.subscribed).toBe(false);
    });
  });

  describe('2. External Reminder Scheduler (Cloud Scheduler Endpoint)', () => {
    it('rejects unconfigured secret (503) and unauthorized requests (401); accepts valid secret', async () => {
      delete process.env.SCHEDULER_SECRET;
      const unconfRes = await fetch(`${baseUrl}/api/internal/reminders/process`, {
        method: 'POST',
      });
      expect(unconfRes.status).toBe(503);

      process.env.SCHEDULER_SECRET = 'expected-secret';
      const noHeaderRes = await fetch(`${baseUrl}/api/internal/reminders/process`, {
        method: 'POST',
      });
      expect(noHeaderRes.status).toBe(401);

      const wrongHeaderRes = await fetch(`${baseUrl}/api/internal/reminders/process`, {
        method: 'POST',
        headers: { 'x-scheduler-secret': 'wrong-secret' },
      });
      expect(wrongHeaderRes.status).toBe(401);

      const bearerRes = await fetch(`${baseUrl}/api/internal/reminders/process`, {
        method: 'POST',
        headers: { Authorization: 'Bearer expected-secret' },
      });
      expect(bearerRes.status).toBe(200);
      const body = await bearerRes.json();
      expect(body.success).toBe(true);
    });

    it('delivers each eligible reminder at most once across concurrent and repeated invocations', async () => {
      const now = new Date('2026-12-21T12:00:00.000Z');
      getCol('users').set('u1', {
        fcmToken: 'fcm-token-u1',
        timezone: 'UTC',
        preferredReminderTime: '09:00',
      });
      getCol('plants').set('p1', { name: 'Monstera' });
      getCol('reminders').set('r1', {
        userId: 'u1',
        plantId: 'p1',
        type: 'water',
        dueDate: new Date('2026-12-21T10:00:00.000Z'),
        notified: false,
      });

      store.sendBehavior = async (payload) => {
        await new Promise((r) => setTimeout(r, 15));
        store.sendCalls.push({ token: payload.token, notification: payload.notification });
        return `msg-${store.sendCalls.length}`;
      };

      const results = await Promise.all(
        Array.from({ length: 5 }, () => processDueReminders({ now }))
      );

      expect(store.sendCalls).toHaveLength(1);
      expect(results.reduce((s, r) => s + r.delivered, 0)).toBe(1);
      expect(getCol('reminders').get('r1')?.notified).toBe(true);
      expect(getCol(REMINDER_DELIVERIES_COLLECTION).get('r1')?.status).toBe('delivered');

      // Subsequent invocation must not re-send
      const repeat = await processDueReminders({ now });
      expect(repeat.delivered).toBe(0);
      expect(store.sendCalls).toHaveLength(1);
    });

    it('respects user timezone boundaries and delivers missed scheduling windows immediately', () => {
      const dueDate = new Date('2026-12-21T06:00:00.000Z'); // 01:00 EST in America/New_York

      // 12:00 UTC = 07:00 EST (before 09:00 preferredReminderTime) -> defer
      expect(
        isEligibleInUserWindow({
          now: new Date('2026-12-21T12:00:00.000Z'),
          dueDate,
          timeZone: 'America/New_York',
          preferredReminderTime: '09:00',
        })
      ).toBe(false);

      // 14:00 UTC = 09:00 EST (at preferredReminderTime) -> eligible
      expect(
        isEligibleInUserWindow({
          now: new Date('2026-12-21T14:00:00.000Z'),
          dueDate,
          timeZone: 'America/New_York',
          preferredReminderTime: '09:00',
        })
      ).toBe(true);

      // Missed scheduling window: next day at 07:00 EST (even though before 09:00) -> deliver immediately
      expect(
        isEligibleInUserWindow({
          now: new Date('2026-12-22T12:00:00.000Z'),
          dueDate,
          timeZone: 'America/New_York',
          preferredReminderTime: '09:00',
        })
      ).toBe(true);
    });

    it('handles partial failures with backoff retries and clears invalid FCM tokens', async () => {
      const t0 = new Date('2026-12-21T12:00:00.000Z');
      getCol('users').set('u-ok', {
        fcmToken: 'tok-ok',
        timezone: 'UTC',
        preferredReminderTime: '09:00',
      });
      getCol('users').set('u-fail', {
        fcmToken: 'tok-fail',
        timezone: 'UTC',
        preferredReminderTime: '09:00',
      });
      getCol('users').set('u-dead', {
        fcmToken: 'tok-dead',
        timezone: 'UTC',
        preferredReminderTime: '09:00',
      });
      getCol('reminders').set('r-ok', {
        userId: 'u-ok',
        plantId: 'p1',
        type: 'water',
        dueDate: new Date('2026-12-21T09:00:00.000Z'),
        notified: false,
      });
      getCol('reminders').set('r-fail', {
        userId: 'u-fail',
        plantId: 'p1',
        type: 'mist',
        dueDate: new Date('2026-12-21T09:00:00.000Z'),
        notified: false,
      });
      getCol('reminders').set('r-dead', {
        userId: 'u-dead',
        plantId: 'p1',
        type: 'prune',
        dueDate: new Date('2026-12-21T09:00:00.000Z'),
        notified: false,
      });

      let failOnce = true;
      store.sendBehavior = async (payload) => {
        if (payload.token === 'tok-fail' && failOnce) {
          failOnce = false;
          throw new Error('Transient FCM outage');
        }
        if (payload.token === 'tok-dead') {
          const err: any = new Error('Token not registered');
          err.errorInfo = { code: 'messaging/registration-token-not-registered' };
          throw err;
        }
        store.sendCalls.push({ token: payload.token, notification: payload.notification });
        return `msg-${store.sendCalls.length}`;
      };

      const firstRun = await processDueReminders({ now: t0 });
      expect(firstRun.delivered).toBe(1);
      expect(firstRun.failed).toBe(1);
      expect(firstRun.skipped).toBe(1);

      expect(getCol('reminders').get('r-ok')?.notified).toBe(true);
      expect(getCol('reminders').get('r-fail')?.notified).toBe(false);
      expect(getCol('reminders').get('r-dead')?.notified).toBe(true);
      expect(getCol('users').get('u-dead')?.fcmToken).toBeNull();
      expect(getCol(REMINDER_DELIVERIES_COLLECTION).get('r-fail')?.status).toBe('failed');

      // Retry immediately (within backoff) should skip r-fail
      const immediateRetry = await processDueReminders({ now: new Date(t0.getTime() + 10_000) });
      expect(immediateRetry.delivered).toBe(0);
      expect(immediateRetry.alreadyClaimed).toBe(1);

      // Retry after backoff window (10 minutes > 5m initial backoff) succeeds once
      const delayedRetry = await processDueReminders({ now: new Date(t0.getTime() + 10 * 60 * 1000) });
      expect(delayedRetry.delivered).toBe(1);
      expect(getCol('reminders').get('r-fail')?.notified).toBe(true);
      expect(getCol(REMINDER_DELIVERIES_COLLECTION).get('r-fail')?.status).toBe('delivered');
    });
  });
});
