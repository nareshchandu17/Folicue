import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import crypto from 'crypto';
import type { Server } from 'http';
import type { AddressInfo } from 'net';

// In-memory Firestore mock with DB-availability toggle for HTTP webhook tests
const mockDbState = vi.hoisted(() => {
  const store = new Map<string, Map<string, Record<string, any>>>();
  let dbEnabled = true;

  const getCol = (name: string) => {
    if (!store.has(name)) store.set(name, new Map());
    return store.get(name)!;
  };

  const makeDocRef = (colName: string, docId: string) => ({
    id: docId,
    _colName: colName,
    get: async () => {
      const data = getCol(colName).get(docId);
      return {
        exists: Boolean(data),
        id: docId,
        ref: makeDocRef(colName, docId),
        data: () => (data ? { ...data } : undefined),
      };
    },
    set: async (data: Record<string, any>, opts?: { merge?: boolean }) => {
      const col = getCol(colName);
      const prev = opts?.merge ? col.get(docId) || {} : {};
      col.set(docId, { ...prev, ...data });
    },
  });

  const adminDb = {
    collection: (colName: string) => ({
      doc: (docId: string) => makeDocRef(colName, docId),
      where: (field: string, _op: string, value: any) => ({
        get: async () => ({
          docs: Array.from(getCol(colName).entries())
            .filter(([, d]) => d[field] === value)
            .map(([id, d]) => ({
              id,
              ref: makeDocRef(colName, id),
              data: () => ({ ...d }),
            })),
        }),
      }),
    }),
    batch: () => {
      const ops: Array<() => void> = [];
      return {
        set: (ref: any, data: Record<string, any>, opts?: { merge?: boolean }) => {
          ops.push(() => {
            const col = getCol(ref._colName);
            const prev = opts?.merge ? col.get(ref.id) || {} : {};
            col.set(ref.id, { ...prev, ...data });
          });
        },
        commit: async () => {
          for (const op of ops) op();
        },
      };
    },
    runTransaction: async <T>(fn: (tx: any) => Promise<T>): Promise<T> => {
      const pending: Array<() => void> = [];
      const tx = {
        get: async (ref: any) => ref.get(),
        set: (ref: any, data: Record<string, any>, opts?: { merge?: boolean }) => {
          pending.push(() => {
            const col = getCol(ref._colName);
            const prev = opts?.merge ? col.get(ref.id) || {} : {};
            col.set(ref.id, { ...prev, ...data });
          });
        },
      };
      const out = await fn(tx);
      for (const write of pending) write();
      return out;
    },
  };

  return {
    firebaseAdmin: {
      get adminDb() {
        return dbEnabled ? adminDb : null;
      },
      adminAuth: null,
      adminMessaging: null,
      adminStorage: null,
    },
    setDbEnabled: (enabled: boolean) => {
      dbEnabled = enabled;
    },
    seedOrder: (orderId: string, userId: string, amountPaise = 19900) => {
      getCol('transactions').set(orderId, {
        id: `tx_${orderId}`,
        userId,
        userEmail: 'wh-http@folicue.ai',
        orderId,
        razorpayOrderId: orderId,
        planId: 'pro',
        planName: 'Folicue Grower Plan',
        billingCycle: 'monthly',
        amount: amountPaise / 100,
        amountPaise,
        currency: 'INR',
        status: 'created',
        createdAt: new Date().toISOString(),
      });
    },
    getDoc: (col: string, id: string) => getCol(col).get(id),
    clear: () => store.clear(),
  };
});

vi.mock('../src/services/firebase-admin', () => ({
  firebaseAdmin: mockDbState.firebaseAdmin,
}));

import { createApp } from '../server';

function signRawBody(rawBody: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(Buffer.from(rawBody, 'utf8')).digest('hex');
}

describe('Dedicated Webhook HTTP Suite (/api/razorpay/webhook)', () => {
  const WEBHOOK_SECRET = 'http_webhook_test_secret_32chars!';
  let server: Server | null = null;
  let baseUrl = '';

  beforeEach(async () => {
    process.env.RAZORPAY_WEBHOOK_SECRET = WEBHOOK_SECRET;
    mockDbState.setDbEnabled(true);
    mockDbState.clear();

    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server!.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterEach(async () => {
    if (server) {
      await new Promise<void>((resolve) => server!.close(() => resolve()));
      server = null;
    }
  });

  it('1. Valid signature and successful processing -> 200 (verifies raw body formatting)', async () => {
    mockDbState.seedOrder('order_http_valid_01', 'user_http_valid_01', 19900);

    // Intentionally non-canonical whitespace to prove rawBody (not re-serialized JSON) is verified
    const rawBody = `{
      "entity": "event",
      "event": "payment.captured",
      "created_at": 1719300000,
      "payload": {
        "payment": {
          "entity": {
            "id": "pay_http_valid_01",
            "order_id": "order_http_valid_01",
            "amount": 19900,
            "currency": "INR",
            "status": "captured",
            "method": "upi"
          }
        }
      }
    }`;
    const sig = signRawBody(rawBody, WEBHOOK_SECRET);

    const res = await fetch(`${baseUrl}/api/razorpay/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': sig,
        'x-razorpay-event-id': 'evt_http_valid_01',
      },
      body: rawBody,
    });

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.received).toBe(true);
    expect(json.action).toBe('entitlement_activated');
    expect(mockDbState.getDoc('subscriptions', 'user_http_valid_01')?.isPro).toBe(true);
  });

  it('2. Invalid signature -> 401', async () => {
    const rawBody = JSON.stringify({
      entity: 'event',
      event: 'payment.captured',
      created_at: 1719300001,
      payload: {},
    });

    const res = await fetch(`${baseUrl}/api/razorpay/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': '0'.repeat(64),
        'x-razorpay-event-id': 'evt_http_bad_sig_01',
      },
      body: rawBody,
    });

    expect(res.status).toBe(401);
  });

  it('3. Missing signature -> 400', async () => {
    const rawBody = JSON.stringify({
      entity: 'event',
      event: 'payment.captured',
      created_at: 1719300002,
      payload: {},
    });

    const res = await fetch(`${baseUrl}/api/razorpay/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-event-id': 'evt_http_missing_sig_01',
      },
      body: rawBody,
    });

    expect(res.status).toBe(400);
  });

  it('4. Duplicate event already processed -> 200 (duplicate: true)', async () => {
    mockDbState.seedOrder('order_http_dup_01', 'user_http_dup_01', 19900);

    const rawBody = JSON.stringify({
      entity: 'event',
      event: 'payment.captured',
      created_at: 1719300003,
      payload: {
        payment: {
          entity: {
            id: 'pay_http_dup_01',
            order_id: 'order_http_dup_01',
            amount: 19900,
            currency: 'INR',
            status: 'captured',
          },
        },
      },
    });
    const sig = signRawBody(rawBody, WEBHOOK_SECRET);

    const first = await fetch(`${baseUrl}/api/razorpay/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': sig,
        'x-razorpay-event-id': 'evt_http_dup_01',
      },
      body: rawBody,
    });
    expect(first.status).toBe(200);

    const second = await fetch(`${baseUrl}/api/razorpay/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': sig,
        'x-razorpay-event-id': 'evt_http_dup_01',
      },
      body: rawBody,
    });
    expect(second.status).toBe(200);
    const json = await second.json();
    expect(json.duplicate).toBe(true);
    expect(json.action).toBe('skipped_duplicate');
  });

  it('5. Firestore unavailable during processing -> 500', async () => {
    mockDbState.setDbEnabled(false);

    const rawBody = JSON.stringify({
      entity: 'event',
      event: 'payment.captured',
      created_at: 1719300004,
      payload: {
        payment: {
          entity: {
            id: 'pay_http_dbdown_01',
            order_id: 'order_http_dbdown_01',
            amount: 19900,
            currency: 'INR',
            status: 'captured',
          },
        },
      },
    });
    const sig = signRawBody(rawBody, WEBHOOK_SECRET);

    const res = await fetch(`${baseUrl}/api/razorpay/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': sig,
        'x-razorpay-event-id': 'evt_http_dbdown_01',
      },
      body: rawBody,
    });

    expect(res.status).toBe(500);
  });

  it('6. Valid event with unsupported event type -> 200 acknowledged without granting access', async () => {
    const rawBody = JSON.stringify({
      entity: 'event',
      event: 'invoice.paid',
      created_at: 1719300005,
      payload: {
        invoice: { entity: { id: 'inv_123', amount: 19900 } },
      },
    });
    const sig = signRawBody(rawBody, WEBHOOK_SECRET);

    const res = await fetch(`${baseUrl}/api/razorpay/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': sig,
        'x-razorpay-event-id': 'evt_http_unsupported_01',
      },
      body: rawBody,
    });

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.received).toBe(true);
    expect(json.handled).toBe(false);
  });

  it('7. Malformed payload -> explicitly handled without granting access', async () => {
    const rawBody = JSON.stringify({
      entity: 'event',
      event: 'payment.captured',
      // missing created_at and payload
      badField: 123,
    });
    const sig = signRawBody(rawBody, WEBHOOK_SECRET);

    const res = await fetch(`${baseUrl}/api/razorpay/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': sig,
        'x-razorpay-event-id': 'evt_http_malformed_01',
      },
      body: rawBody,
    });

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.received).toBe(true);
    expect(json.handled).toBe(false);
    expect(mockDbState.getDoc('subscriptions', 'undefined')).toBeUndefined();
  });
});
