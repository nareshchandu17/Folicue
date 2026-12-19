import { describe, it, expect, beforeEach, vi } from 'vitest';
import crypto from 'crypto';

// Mock only the external Razorpay SDK; Firestore runs against the real Firebase Emulator Suite.
const mockGateway = vi.hoisted(() => {
  let lastOrderId = '';
  let lastOrderAmount = 190800;
  let nextPaymentOverride: {
    order_id?: string | null;
    amount?: number;
    currency?: string;
    status?: string;
    method?: string;
  } | null = null;

  return {
    setNextPaymentOverride: (override: typeof nextPaymentOverride) => {
      nextPaymentOverride = override;
    },
    consumePaymentRecord: (paymentId: string) => {
      const ov = nextPaymentOverride;
      nextPaymentOverride = null;
      return {
        id: paymentId,
        order_id: ov && 'order_id' in ov ? ov.order_id : lastOrderId,
        amount: ov?.amount ?? lastOrderAmount,
        currency: ov?.currency ?? 'INR',
        status: ov?.status ?? 'captured',
        method: ov?.method ?? 'upi'
      };
    },
    recordCreatedOrder: (id: string, amount: number) => {
      lastOrderId = id;
      lastOrderAmount = amount;
    }
  };
});

vi.mock('razorpay', () => ({
  default: class MockRazorpay {
    orders = {
      create: vi.fn().mockImplementation(async (params: any) => {
        const id = `order_emu_${Math.random().toString(36).substring(2, 12)}`;
        mockGateway.recordCreatedOrder(id, Number(params.amount));
        return {
          id,
          amount: params.amount,
          currency: params.currency || 'INR',
          receipt: params.receipt,
          notes: params.notes,
          status: 'created'
        };
      })
    };
    payments = {
      fetch: vi.fn().mockImplementation(async (paymentId: string) =>
        mockGateway.consumePaymentRecord(paymentId)
      )
    };
  }
}));

import { firebaseAdmin } from '../src/services/firebase-admin';
import {
  createPaymentOrder,
  verifyPayment,
  processWebhookEvent,
  getAuthoritativeSubscription,
  OrderCreationError,
  PaymentVerificationError
} from '../src/server/paymentService';

const hasFirestoreEmulator = Boolean(process.env.FIRESTORE_EMULATOR_HOST);

const COLLECTIONS = [
  'transactions',
  'payments',
  'subscriptions',
  'users',
  'razorpayWebhookEvents',
  'refunds',
  'order_attempts'
];

async function clearEmulatorCollections() {
  const db = firebaseAdmin?.adminDb;
  if (!db) return;
  for (const col of COLLECTIONS) {
    const snap = await db.collection(col).get();
    if (snap.empty) continue;
    const batch = db.batch();
    for (const doc of snap.docs) {
      batch.delete(doc.ref);
    }
    await batch.commit();
  }
}

describe.skipIf(!hasFirestoreEmulator)(
  'Level 2 — Payment Integration Tests (Firebase Emulator Suite + Mocked Razorpay)',
  () => {
    const TEST_KEY_ID = 'rzp_test_emulatorKey123456';
    const TEST_KEY_SECRET = 'emulatorRazorpaySecretKey32Chars!!';
    const TEST_WEBHOOK_SECRET = 'emulatorWebhookSecretKey32Chars!';

    beforeEach(async () => {
      process.env.RAZORPAY_KEY_ID = TEST_KEY_ID;
      process.env.RAZORPAY_KEY_SECRET = TEST_KEY_SECRET;
      process.env.RAZORPAY_WEBHOOK_SECRET = TEST_WEBHOOK_SECRET;
      mockGateway.setNextPaymentOverride(null);
      await clearEmulatorCollections();
    });

    it('1. Create Pro monthly order -> Correct ₹199 amount in paise (19900)', async () => {
      const order = await createPaymentOrder({
        userId: 'emu_user_pro_m',
        userEmail: 'pro-m@folicue.ai',
        planId: 'pro',
        billingCycle: 'monthly'
      });

      expect(order.amount).toBe(19900);
      expect(order.currency).toBe('INR');

      const doc = await firebaseAdmin!.adminDb.collection('transactions').doc(order.orderId).get();
      expect(doc.exists).toBe(true);
      expect(doc.data()?.amountPaise).toBe(19900);
      expect(doc.data()?.planId).toBe('pro');
      expect(doc.data()?.billingCycle).toBe('monthly');
    });

    it('2. Create Pro yearly order -> Correct ₹1,908 amount in paise (190800)', async () => {
      const order = await createPaymentOrder({
        userId: 'emu_user_pro_y',
        userEmail: 'pro-y@folicue.ai',
        planId: 'pro',
        billingCycle: 'yearly'
      });

      expect(order.amount).toBe(190800);
      const doc = await firebaseAdmin!.adminDb.collection('transactions').doc(order.orderId).get();
      expect(doc.exists).toBe(true);
      expect(doc.data()?.amountPaise).toBe(190800);
      expect(doc.data()?.planId).toBe('pro');
      expect(doc.data()?.billingCycle).toBe('yearly');
    });

    it('3. Create Nursery monthly order -> Correct ₹1,299 amount in paise (129900)', async () => {
      const order = await createPaymentOrder({
        userId: 'emu_user_nursery_m',
        userEmail: 'nursery-m@folicue.ai',
        planId: 'nursery',
        billingCycle: 'monthly'
      });

      expect(order.amount).toBe(129900);
      const doc = await firebaseAdmin!.adminDb.collection('transactions').doc(order.orderId).get();
      expect(doc.exists).toBe(true);
      expect(doc.data()?.amountPaise).toBe(129900);
      expect(doc.data()?.planId).toBe('nursery');
      expect(doc.data()?.billingCycle).toBe('monthly');
    });

    it('4. Create Nursery yearly order -> Correct ₹11,688 amount in paise (1168800)', async () => {
      const order = await createPaymentOrder({
        userId: 'emu_user_nursery_y',
        userEmail: 'nursery-y@folicue.ai',
        planId: 'nursery',
        billingCycle: 'yearly'
      });

      expect(order.amount).toBe(1168800);
      const doc = await firebaseAdmin!.adminDb.collection('transactions').doc(order.orderId).get();
      expect(doc.exists).toBe(true);
      expect(doc.data()?.amountPaise).toBe(1168800);
      expect(doc.data()?.planId).toBe('nursery');
      expect(doc.data()?.billingCycle).toBe('yearly');
    });

    it('5. Firestore write fails during order creation -> Order is not returned as successfully persisted', async () => {
      const db = firebaseAdmin!.adminDb;
      const origBatch = db.batch.bind(db);
      let batchCallCount = 0;
      const batchSpy = vi.spyOn(db, 'batch').mockImplementation(() => {
        batchCallCount += 1;
        const realBatch = origBatch();
        // Call 1 is internal to runTransaction(order_attempts); Call 2 is the durable order batch.commit()
        if (batchCallCount === 2) {
          vi.spyOn(realBatch, 'commit').mockRejectedValueOnce(
            new Error('Emulator order batch commit failure')
          );
        }
        return realBatch;
      });

      await expect(
        createPaymentOrder({
          userId: 'emu_user_fail_order',
          userEmail: 'fail-order@folicue.ai',
          planId: 'pro',
          billingCycle: 'monthly'
        })
      ).rejects.toMatchObject({
        name: 'OrderCreationError',
        statusCode: 503
      });

      batchSpy.mockRestore();

      const snap = await db
        .collection('transactions')
        .where('userId', '==', 'emu_user_fail_order')
        .get();
      expect(snap.empty).toBe(true);
    });

    it('6. Firestore write fails during verification -> No success response or entitlement', async () => {
      const userId = 'emu_user_fail_verify';
      const order = await createPaymentOrder({
        userId,
        userEmail: 'fail-verify@folicue.ai',
        planId: 'nursery',
        billingCycle: 'monthly'
      });

      const paymentId = 'pay_emu_fail_verify_01';
      const sig = crypto
        .createHmac('sha256', TEST_KEY_SECRET)
        .update(`${order.orderId}|${paymentId}`)
        .digest('hex');

      const db = firebaseAdmin!.adminDb;
      const txSpy = vi
        .spyOn(db, 'runTransaction')
        .mockRejectedValueOnce(new Error('Emulator transaction failure'));

      await expect(
        verifyPayment({
          userId,
          userEmail: 'fail-verify@folicue.ai',
          razorpay_order_id: order.orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: sig
        })
      ).rejects.toMatchObject({
        name: 'PaymentVerificationError',
        statusCode: 503
      });

      txSpy.mockRestore();

      const txDoc = await db.collection('transactions').doc(order.orderId).get();
      expect(txDoc.data()?.status).toBe('created');
      const sub = await getAuthoritativeSubscription(userId);
      expect(sub.isPro).toBe(false);
    });

    it('7. Another user verifies the order -> 403', async () => {
      const ownerOrder = await createPaymentOrder({
        userId: 'emu_owner_01',
        userEmail: 'owner@folicue.ai',
        planId: 'pro',
        billingCycle: 'monthly'
      });

      const paymentId = 'pay_emu_stolen_01';
      const sig = crypto
        .createHmac('sha256', TEST_KEY_SECRET)
        .update(`${ownerOrder.orderId}|${paymentId}`)
        .digest('hex');

      await expect(
        verifyPayment({
          userId: 'emu_attacker_02',
          userEmail: 'attacker@folicue.ai',
          razorpay_order_id: ownerOrder.orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: sig
        })
      ).rejects.toMatchObject({
        name: 'PaymentVerificationError',
        statusCode: 403
      });
    });

    it('8. Unknown order is verified -> 404', async () => {
      const unknownOrderId = 'order_emu_unknown_999';
      const paymentId = 'pay_emu_unknown_999';
      const sig = crypto
        .createHmac('sha256', TEST_KEY_SECRET)
        .update(`${unknownOrderId}|${paymentId}`)
        .digest('hex');

      await expect(
        verifyPayment({
          userId: 'emu_user_unknown',
          userEmail: 'unknown@folicue.ai',
          razorpay_order_id: unknownOrderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: sig
        })
      ).rejects.toMatchObject({
        name: 'PaymentVerificationError',
        statusCode: 404
      });
    });

    it('9. Payment has wrong amount -> Rejected', async () => {
      const userId = 'emu_user_wrong_amount';
      const order = await createPaymentOrder({
        userId,
        userEmail: 'wrong-amt@folicue.ai',
        planId: 'nursery',
        billingCycle: 'monthly'
      });

      const paymentId = 'pay_emu_wrong_amt_01';
      const sig = crypto
        .createHmac('sha256', TEST_KEY_SECRET)
        .update(`${order.orderId}|${paymentId}`)
        .digest('hex');

      mockGateway.setNextPaymentOverride({
        order_id: order.orderId,
        amount: 19900, // Pro monthly instead of Nursery monthly 129900
        currency: 'INR',
        status: 'captured'
      });

      await expect(
        verifyPayment({
          userId,
          userEmail: 'wrong-amt@folicue.ai',
          razorpay_order_id: order.orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: sig
        })
      ).rejects.toMatchObject({
        name: 'PaymentVerificationError',
        statusCode: 400
      });
    });

    it('10. Payment has wrong currency -> Rejected', async () => {
      const userId = 'emu_user_wrong_curr';
      const order = await createPaymentOrder({
        userId,
        userEmail: 'wrong-curr@folicue.ai',
        planId: 'pro',
        billingCycle: 'monthly'
      });

      const paymentId = 'pay_emu_wrong_curr_01';
      const sig = crypto
        .createHmac('sha256', TEST_KEY_SECRET)
        .update(`${order.orderId}|${paymentId}`)
        .digest('hex');

      mockGateway.setNextPaymentOverride({
        order_id: order.orderId,
        amount: 19900,
        currency: 'USD',
        status: 'captured'
      });

      await expect(
        verifyPayment({
          userId,
          userEmail: 'wrong-curr@folicue.ai',
          razorpay_order_id: order.orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: sig
        })
      ).rejects.toMatchObject({
        name: 'PaymentVerificationError',
        statusCode: 400
      });
    });

    it('11. Same payment verified twice -> One entitlement, no duplicate extension', async () => {
      const userId = 'emu_user_idempotent_verify';
      const order = await createPaymentOrder({
        userId,
        userEmail: 'idem-verify@folicue.ai',
        planId: 'pro',
        billingCycle: 'yearly'
      });

      const paymentId = 'pay_emu_idem_verify_01';
      const sig = crypto
        .createHmac('sha256', TEST_KEY_SECRET)
        .update(`${order.orderId}|${paymentId}`)
        .digest('hex');

      const first = await verifyPayment({
        userId,
        userEmail: 'idem-verify@folicue.ai',
        razorpay_order_id: order.orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: sig
      });

      const second = await verifyPayment({
        userId,
        userEmail: 'idem-verify@folicue.ai',
        razorpay_order_id: order.orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: sig
      });

      expect(first.success).toBe(true);
      expect(second.success).toBe(true);
      expect(second.subscription.expiresAt).toBe(first.subscription.expiresAt);
      expect(second.subscription.paymentId).toBe(paymentId);
    });

    it('12. Duplicate webhook -> One logical processing operation', async () => {
      const userId = 'emu_user_dup_webhook';
      const order = await createPaymentOrder({
        userId,
        userEmail: 'dup-wh@folicue.ai',
        planId: 'nursery',
        billingCycle: 'yearly'
      });

      const eventId = 'evt_emu_duplicate_01';
      const payload: any = {
        entity: 'event',
        event: 'payment.captured',
        created_at: 1719200000,
        payload: {
          payment: {
            entity: {
              id: 'pay_emu_dup_wh_01',
              order_id: order.orderId,
              amount: 1168800,
              currency: 'INR',
              status: 'captured',
              notes: { userId }
            }
          }
        }
      };

      const first = await processWebhookEvent(payload, eventId);
      const second = await processWebhookEvent(payload, eventId);

      expect(first.action).toBe('entitlement_activated');
      expect(second.duplicate).toBe(true);
      expect(second.action).toBe('skipped_duplicate');

      const eventDoc = await firebaseAdmin!.adminDb
        .collection('razorpayWebhookEvents')
        .doc(eventId)
        .get();
      expect(eventDoc.data()?.status).toBe('processed');
      expect(eventDoc.data()?.attempts).toBe(1);

      const sub = await getAuthoritativeSubscription(userId);
      expect(sub.isPro).toBe(true);
      expect(sub.planId).toBe('nursery');
    });

    it('13. Webhook processing fails -> Retry remains possible', async () => {
      const userId = 'emu_user_wh_retry';
      const order = await createPaymentOrder({
        userId,
        userEmail: 'wh-retry@folicue.ai',
        planId: 'pro',
        billingCycle: 'monthly'
      });

      const eventId = 'evt_emu_retry_01';
      const payload: any = {
        entity: 'event',
        event: 'payment.captured',
        created_at: 1719200100,
        payload: {
          payment: {
            entity: {
              id: 'pay_emu_wh_retry_01',
              order_id: order.orderId,
              amount: 19900,
              currency: 'INR',
              status: 'captured',
              notes: { userId }
            }
          }
        }
      };

      const db = firebaseAdmin!.adminDb;
      const origRunTransaction = db.runTransaction.bind(db);
      let callCount = 0;
      const txSpy = vi.spyOn(db, 'runTransaction').mockImplementation(async (fn: any) => {
        callCount += 1;
        if (callCount === 2) {
          throw new Error('Simulated emulator reconciliation failure');
        }
        return origRunTransaction(fn);
      });

      await expect(processWebhookEvent(payload, eventId)).rejects.toThrow(
        /Simulated emulator reconciliation failure/i
      );
      txSpy.mockRestore();

      const failedDoc = await db.collection('razorpayWebhookEvents').doc(eventId).get();
      expect(failedDoc.data()?.status).toBe('failed');
      expect((await getAuthoritativeSubscription(userId)).isPro).toBe(false);

      const retryRes = await processWebhookEvent(payload, eventId);
      expect(retryRes.action).toBe('entitlement_activated');

      const processedDoc = await db.collection('razorpayWebhookEvents').doc(eventId).get();
      expect(processedDoc.data()?.status).toBe('processed');
      expect(processedDoc.data()?.attempts).toBe(2);
      expect((await getAuthoritativeSubscription(userId)).isPro).toBe(true);
    });

    it('14. Partial refund -> Correct partial refund state (entitlement stays active)', async () => {
      const userId = 'emu_user_partial_refund';
      const order = await createPaymentOrder({
        userId,
        userEmail: 'partial-emu@folicue.ai',
        planId: 'pro',
        billingCycle: 'monthly'
      });

      const paymentId = 'pay_emu_partial_01';
      await processWebhookEvent(
        {
          entity: 'event',
          event: 'payment.captured',
          created_at: 1719200200,
          payload: {
            payment: {
              entity: {
                id: paymentId,
                order_id: order.orderId,
                amount: 19900,
                currency: 'INR',
                status: 'captured',
                notes: { userId }
              }
            }
          }
        } as any,
        'evt_emu_partial_cap_01'
      );

      const res = await processWebhookEvent(
        {
          entity: 'event',
          event: 'refund.processed',
          created_at: 1719200300,
          payload: {
            refund: {
              entity: {
                id: 'rfnd_emu_partial_01',
                payment_id: paymentId,
                amount: 5000,
                currency: 'INR',
                status: 'processed'
              }
            }
          }
        } as any,
        'evt_emu_partial_rfnd_01'
      );

      expect(res.action).toBe('partial_refund_recorded');

      const txDoc = await firebaseAdmin!.adminDb.collection('transactions').doc(order.orderId).get();
      expect(txDoc.data()?.status).toBe('partially_refunded');
      expect(txDoc.data()?.refundedAmountPaise).toBe(5000);

      const sub = await getAuthoritativeSubscription(userId);
      expect(sub.isPro).toBe(true);
      expect(sub.status).toBe('active');
    });

    it('15. Full refund -> Entitlement updated according to refund policy (canceled)', async () => {
      const userId = 'emu_user_full_refund';
      const order = await createPaymentOrder({
        userId,
        userEmail: 'full-emu@folicue.ai',
        planId: 'nursery',
        billingCycle: 'monthly'
      });

      const paymentId = 'pay_emu_full_01';
      await processWebhookEvent(
        {
          entity: 'event',
          event: 'payment.captured',
          created_at: 1719200400,
          payload: {
            payment: {
              entity: {
                id: paymentId,
                order_id: order.orderId,
                amount: 129900,
                currency: 'INR',
                status: 'captured',
                notes: { userId }
              }
            }
          }
        } as any,
        'evt_emu_full_cap_01'
      );

      const res = await processWebhookEvent(
        {
          entity: 'event',
          event: 'refund.processed',
          created_at: 1719200500,
          payload: {
            refund: {
              entity: {
                id: 'rfnd_emu_full_01',
                payment_id: paymentId,
                amount: 129900,
                currency: 'INR',
                status: 'processed'
              }
            }
          }
        } as any,
        'evt_emu_full_rfnd_01'
      );

      expect(res.action).toBe('refund_processed');

      const txDoc = await firebaseAdmin!.adminDb.collection('transactions').doc(order.orderId).get();
      expect(txDoc.data()?.status).toBe('refunded');
      expect(txDoc.data()?.refundedAmountPaise).toBe(129900);

      const sub = await getAuthoritativeSubscription(userId);
      expect(sub.isPro).toBe(false);
      expect(sub.status).toBe('canceled');
    });
  }
);
