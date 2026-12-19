import { describe, it, expect, beforeEach, vi } from 'vitest';
import crypto from 'crypto';

// Hermetic in-memory Firestore Admin mock with fault injection for durability tests
const mockFirestore = vi.hoisted(() => {
  const store = new Map<string, Map<string, Record<string, any>>>();
  let failNextWrite = false;
  let failNextBatchCommit = false;
  let failTransactionCountdown = 0;
  let dbEnabled = true;
  let nextPaymentStatus = 'captured';
  let lastOrderId = '';
  let nextPaymentOrderIdOverride: string | null = null;

  const getCollection = (name: string) => {
    if (!store.has(name)) store.set(name, new Map());
    return store.get(name)!;
  };

  const makeDocRef = (colName: string, docId: string) => ({
    id: docId,
    _colName: colName,
    get: async () => {
      const data = getCollection(colName).get(docId);
      return {
        exists: Boolean(data),
        id: docId,
        ref: makeDocRef(colName, docId),
        data: () => (data ? { ...data } : undefined),
      };
    },
    set: async (data: Record<string, any>, opts?: { merge?: boolean }) => {
      if (failNextWrite) {
        failNextWrite = false;
        throw new Error('Simulated Firestore write failure');
      }
      const col = getCollection(colName);
      const prev = opts?.merge ? col.get(docId) || {} : {};
      col.set(docId, { ...prev, ...data });
    },
  });

  const adminDb = {
    collection: (colName: string) => ({
      doc: (docId: string) => makeDocRef(colName, docId),
      where: (field: string, _op: string, value: any) => ({
        orderBy: () => ({
          get: async () => {
            const docs = Array.from(getCollection(colName).entries())
              .filter(([, d]) => d[field] === value)
              .map(([id, d]) => ({
                id,
                ref: makeDocRef(colName, id),
                data: () => ({ ...d }),
              }));
            return { docs };
          },
        }),
        get: async () => {
          const docs = Array.from(getCollection(colName).entries())
            .filter(([, d]) => d[field] === value)
            .map(([id, d]) => ({
              id,
              ref: makeDocRef(colName, id),
              data: () => ({ ...d }),
            }));
          return { docs };
        },
      }),
    }),
    batch: () => {
      const ops: Array<() => void> = [];
      return {
        set: (ref: any, data: Record<string, any>, opts?: { merge?: boolean }) => {
          ops.push(() => {
            const col = getCollection(ref._colName);
            const prev = opts?.merge ? col.get(ref.id) || {} : {};
            col.set(ref.id, { ...prev, ...data });
          });
        },
        commit: async () => {
          if (failNextWrite || failNextBatchCommit) {
            failNextWrite = false;
            failNextBatchCommit = false;
            throw new Error('Simulated Firestore batch commit failure');
          }
          for (const op of ops) op();
        },
      };
    },
    runTransaction: async <T>(fn: (tx: any) => Promise<T>): Promise<T> => {
      if (failNextWrite) {
        failNextWrite = false;
        throw new Error('Simulated Firestore transaction failure');
      }
      if (failTransactionCountdown > 0) {
        failTransactionCountdown -= 1;
        if (failTransactionCountdown === 0) {
          throw new Error('Simulated Firestore transaction failure');
        }
      }
      const pendingWrites: Array<() => void> = [];
      const tx = {
        get: async (ref: any) => ref.get(),
        set: (ref: any, data: Record<string, any>, opts?: { merge?: boolean }) => {
          pendingWrites.push(() => {
            const col = getCollection(ref._colName);
            const prev = opts?.merge ? col.get(ref.id) || {} : {};
            col.set(ref.id, { ...prev, ...data });
          });
        },
      };
      const result = await fn(tx);
      for (const write of pendingWrites) write();
      return result;
    },
  };

  return {
    firebaseAdmin: {
      get adminDb() {
        return dbEnabled ? adminDb : null;
      },
    },
    setDbEnabled: (enabled: boolean) => {
      dbEnabled = enabled;
    },
    setFailNextWrite: (fail: boolean) => {
      failNextWrite = fail;
    },
    setFailNextBatchCommit: (fail: boolean) => {
      failNextBatchCommit = fail;
    },
    setFailTransactionOnCall: (n: number) => {
      failTransactionCountdown = n;
    },
    setNextPaymentStatus: (status: string) => {
      nextPaymentStatus = status;
    },
    consumeNextPaymentStatus: () => {
      const s = nextPaymentStatus;
      nextPaymentStatus = 'captured';
      return s;
    },
    setLastOrderId: (id: string) => {
      lastOrderId = id;
    },
    setNextPaymentOrderIdOverride: (id: string | null) => {
      nextPaymentOrderIdOverride = id;
    },
    consumePaymentOrderId: () => {
      const id = nextPaymentOrderIdOverride !== null ? nextPaymentOrderIdOverride : lastOrderId;
      nextPaymentOrderIdOverride = null;
      return id;
    },
    getDoc: (col: string, id: string) => getCollection(col).get(id),
    clearAll: () => store.clear(),
  };
});

vi.mock('../src/services/firebase-admin', () => ({
  firebaseAdmin: mockFirestore.firebaseAdmin,
}));

import { 
  createPaymentOrder, 
  verifyPayment, 
  verifyWebhookSignature, 
  processWebhookEvent, 
  getAuthoritativeSubscription,
  computeBillingPeriodEnd,
  PaymentVerificationError,
  OrderCreationError
} from '../src/server/paymentService';
import { CANONICAL_PLANS } from '../src/services/paymentSchemas';

// Hermetic mock for external Razorpay gateway API calls (no external network dependency)
vi.mock('razorpay', () => {
  return {
    default: class MockRazorpay {
      orders = {
        create: vi.fn().mockImplementation(async (params: any) => {
          const id = `order_gateway_${Math.random().toString(36).substring(2, 12)}`;
          mockFirestore.setLastOrderId(id);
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
        fetch: vi.fn().mockImplementation(async (paymentId: string) => ({
          id: paymentId,
          order_id: mockFirestore.consumePaymentOrderId(),
          amount: 190800,
          currency: 'INR',
          status: mockFirestore.consumeNextPaymentStatus(),
          method: 'CARD'
        }))
      };
    }
  };
});

describe('Floravia Production Payment Engine', () => {
  const TEST_KEY_ID = 'rzp_test_floraviaSecureTestKey123';
  const TEST_KEY_SECRET = 'floraviaSecretKeyCryptographic32Chars!';
  const TEST_WEBHOOK_SECRET = 'webhookSecretSignatureVerificationKey!';

  const TEST_USER = {
    uid: 'user_botanist_alpha_99',
    email: 'alice.botanist@floravia.ai'
  };

  const ATTACKER_USER = {
    uid: 'user_malicious_attacker_00',
    email: 'attacker@evil.com'
  };

  beforeEach(() => {
    process.env.RAZORPAY_KEY_ID = TEST_KEY_ID;
    process.env.RAZORPAY_KEY_SECRET = TEST_KEY_SECRET;
    process.env.RAZORPAY_WEBHOOK_SECRET = TEST_WEBHOOK_SECRET;
    mockFirestore.setDbEnabled(true);
    mockFirestore.setFailNextWrite(false);
    mockFirestore.setFailNextBatchCommit(false);
  });

  // -------------------------------------------------------------
  // 1. Authoritative Pricing & Order Creation
  // -------------------------------------------------------------
  describe('1. Authoritative Server Order Creation', () => {
    it('creates an order with canonical server pricing (19900 paise for monthly)', async () => {
      const order = await createPaymentOrder({
        userId: TEST_USER.uid,
        userEmail: TEST_USER.email,
        planId: 'pro',
        billingCycle: 'monthly'
      });

      expect(order).toBeDefined();
      expect(order.orderId).toMatch(/^order_/);
      expect(order.amount).toBe(CANONICAL_PLANS.pricing.monthly.amountPaiseINR); // 19900
      expect(order.currency).toBe('INR');
      expect(order.keyId).toBe(TEST_KEY_ID);
      expect(order.notes.userId).toBe(TEST_USER.uid);
      expect(order.notes.billingCycle).toBe('monthly');
    });

    it('creates an annual order with canonical annual pricing (190800 paise)', async () => {
      const order = await createPaymentOrder({
        userId: TEST_USER.uid,
        userEmail: TEST_USER.email,
        planId: 'pro',
        billingCycle: 'yearly'
      });

      expect(order.amount).toBe(CANONICAL_PLANS.pricing.yearly.amountPaiseINR); // 190800
      expect(order.billingCycle).toBe('yearly');
    });

    it('creates a Nursery order with canonical Nursery pricing (129900 paise monthly)', async () => {
      const order = await createPaymentOrder({
        userId: TEST_USER.uid,
        userEmail: TEST_USER.email,
        planId: 'nursery',
        billingCycle: 'monthly'
      });

      expect(order.planId).toBe('nursery');
      expect(order.amount).toBe(129900);
      expect(order.billingCycle).toBe('monthly');
    });

    it('rejects order creation with missing gateway credentials in environment', async () => {
      delete process.env.RAZORPAY_KEY_ID;
      delete process.env.VITE_RAZORPAY_KEY_ID;

      await expect(createPaymentOrder({
        userId: TEST_USER.uid,
        userEmail: TEST_USER.email,
        planId: 'pro',
        billingCycle: 'monthly'
      })).rejects.toThrow(OrderCreationError);
    });

    it('rejects order creation with invalid or unapproved plan tier', async () => {
      await expect(createPaymentOrder({
        userId: TEST_USER.uid,
        userEmail: TEST_USER.email,
        planId: 'unlimited_hacked_plan' as any,
        billingCycle: 'monthly'
      })).rejects.toThrow(OrderCreationError);
    });
  });

  // -------------------------------------------------------------
  // 2. Cryptographic Verification & Anti-Forgery
  // -------------------------------------------------------------
  describe('2. Cryptographic Signature Verification & Anti-Forgery', () => {
    it('successfully verifies a valid cryptographic HMAC SHA-256 signature and grants Pro entitlement', async () => {
      // Step A: Create valid order
      const order = await createPaymentOrder({
        userId: TEST_USER.uid,
        userEmail: TEST_USER.email,
        planId: 'pro',
        billingCycle: 'yearly'
      });

      const paymentId = 'pay_realVerifiedPayment1001';
      const validSignature = crypto
        .createHmac('sha256', TEST_KEY_SECRET)
        .update(`${order.orderId}|${paymentId}`)
        .digest('hex');

      // Step B: Verify payment
      const result = await verifyPayment({
        userId: TEST_USER.uid,
        userEmail: TEST_USER.email,
        razorpay_order_id: order.orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: validSignature
      });

      expect(result.success).toBe(true);
      expect(result.status).toBe('captured');
      expect(result.subscription.isPro).toBe(true);
      expect(result.subscription.planId).toBe('pro');
      expect(result.subscription.status).toBe('active');
      expect(result.paymentId).toBe(paymentId);

      // Verify authoritative subscription lookup
      const authSub = await getAuthoritativeSubscription(TEST_USER.uid);
      expect(authSub.isPro).toBe(true);
      expect(authSub.planId).toBe('pro');
    });

    it('REJECTS forged signature even if prefixed with "sig_"', async () => {
      const order = await createPaymentOrder({
        userId: TEST_USER.uid,
        userEmail: TEST_USER.email,
        planId: 'pro',
        billingCycle: 'monthly'
      });

      const forgedSignature = `sig_${'a'.repeat(60)}`; // 64 chars, starts with sig_

      await expect(verifyPayment({
        userId: TEST_USER.uid,
        userEmail: TEST_USER.email,
        razorpay_order_id: order.orderId,
        razorpay_payment_id: 'pay_attackPayment1002',
        razorpay_signature: forgedSignature
      })).rejects.toThrow(PaymentVerificationError);
    });

    it('REJECTS tampered order ID in signature verification', async () => {
      const validOrder = await createPaymentOrder({
        userId: TEST_USER.uid,
        userEmail: TEST_USER.email,
        planId: 'pro',
        billingCycle: 'monthly'
      });

      const fakeOrderId = 'order_fabricatedOrderId0001';
      const paymentId = 'pay_legitimatePayment1003';
      const signatureForFakeOrder = crypto
        .createHmac('sha256', TEST_KEY_SECRET)
        .update(`${fakeOrderId}|${paymentId}`)
        .digest('hex');

      // Attempting to submit for real order with signature computed for different order
      await expect(verifyPayment({
        userId: TEST_USER.uid,
        userEmail: TEST_USER.email,
        razorpay_order_id: validOrder.orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: signatureForFakeOrder
      })).rejects.toThrow(PaymentVerificationError);
    });

    it('REJECTS verification when key secret is missing', async () => {
      delete process.env.RAZORPAY_KEY_SECRET;

      await expect(verifyPayment({
        userId: TEST_USER.uid,
        userEmail: TEST_USER.email,
        razorpay_order_id: 'order_testOrder12345',
        razorpay_payment_id: 'pay_testPayment12345',
        razorpay_signature: '0'.repeat(64)
      })).rejects.toThrow(PaymentVerificationError);
    });
  });

  // -------------------------------------------------------------
  // 3. Webhooks & Idempotency
  // -------------------------------------------------------------
  describe('3. Webhooks & Idempotent Processing', () => {
    it('validates authentic webhook signature with exact raw payload', () => {
      const rawPayload = JSON.stringify({
        entity: 'event',
        event: 'order.paid',
        created_at: 1718000000
      });

      const validSig = crypto
        .createHmac('sha256', TEST_WEBHOOK_SECRET)
        .update(rawPayload)
        .digest('hex');

      expect(verifyWebhookSignature(rawPayload, validSig)).toBe(true);
    });

    it('rejects tampered or forged webhook payload signature', () => {
      const rawPayload = JSON.stringify({ entity: 'event', event: 'order.paid' });
      const tamperedPayload = JSON.stringify({ entity: 'event', event: 'order.paid', extra: 'tampered' });

      const sigForOriginal = crypto
        .createHmac('sha256', TEST_WEBHOOK_SECRET)
        .update(rawPayload)
        .digest('hex');

      expect(verifyWebhookSignature(tamperedPayload, sigForOriginal)).toBe(false);
      expect(verifyWebhookSignature(rawPayload, 'invalid_signature_hex')).toBe(false);
    });

    it('idempotently handles duplicate webhook deliveries without duplicate side-effects', async () => {
      const targetUserId = 'user_webhook_target_01';
      const order = await createPaymentOrder({
        userId: targetUserId,
        userEmail: 'webhook@folicue.ai',
        planId: 'pro',
        billingCycle: 'yearly'
      });

      const eventPayload: any = {
        entity: 'event',
        event: 'payment.captured',
        created_at: 1718100000,
        payload: {
          payment: {
            entity: {
              id: 'pay_webhookTestPayment999',
              order_id: order.orderId,
              amount: 190800,
              currency: 'INR',
              status: 'captured',
              notes: {
                userId: targetUserId,
                billingCycle: 'yearly'
              }
            }
          }
        }
      };

      const eventId = 'evt_testWebhookEventId001';

      // First delivery: processes and activates entitlement
      const firstResult = await processWebhookEvent(eventPayload, eventId);
      expect(firstResult.handled).toBe(true);
      expect(firstResult.action).toBe('entitlement_activated');

      const userSub = await getAuthoritativeSubscription(targetUserId);
      expect(userSub.isPro).toBe(true);
      expect(mockFirestore.getDoc('transactions', order.orderId)?.status).toBe('captured');

      // Second delivery (duplicate): recognized and skipped safely
      const secondResult = await processWebhookEvent(eventPayload, eventId);
      expect(secondResult.handled).toBe(true);
      expect(secondResult.duplicate).toBe(true);
      expect(secondResult.action).toBe('skipped_duplicate');
    });

    it('handles refund.processed event by canceling subscription entitlement', async () => {
      const refundedUser = 'user_refund_test_42';
      const paymentId = 'pay_refundTargetPayment777';
      const order = await createPaymentOrder({
        userId: refundedUser,
        userEmail: 'refund@folicue.ai',
        planId: 'pro',
        billingCycle: 'monthly'
      });

      // Setup active subscription
      await processWebhookEvent({
        entity: 'event',
        event: 'payment.captured',
        created_at: 1718200000,
        payload: {
          payment: {
            entity: {
              id: paymentId,
              order_id: order.orderId,
              amount: 19900,
              currency: 'INR',
              status: 'captured',
              notes: { userId: refundedUser, billingCycle: 'monthly' }
            }
          }
        }
      } as any, 'evt_sub_setup_01');

      let sub = await getAuthoritativeSubscription(refundedUser);
      expect(sub.isPro).toBe(true);

      // Process refund event
      const refundResult = await processWebhookEvent({
        entity: 'event',
        event: 'refund.processed',
        created_at: 1718200500,
        payload: {
          refund: {
            entity: {
              id: 'rfnd_001',
              payment_id: paymentId,
              amount: 19900,
              currency: 'INR',
              status: 'processed'
            }
          }
        }
      } as any, 'evt_refund_01');

      expect(refundResult.handled).toBe(true);
      expect(refundResult.action).toBe('refund_processed');

      // Entitlement revoked
      sub = await getAuthoritativeSubscription(refundedUser);
      expect(sub.isPro).toBe(false);
      expect(sub.status).toBe('canceled');
    });
  });

  // -------------------------------------------------------------
  // 4. Proof: Unverified Payment NEVER Grants Access
  // -------------------------------------------------------------
  describe('4. Proof: Unverified Payments Never Grant Access', () => {
    it('unauthenticated or unverified user has Free tier with isPro = false', async () => {
      const sub = await getAuthoritativeSubscription('unverified_random_user_999');
      expect(sub.isPro).toBe(false);
      expect(sub.planId).toBe('free');
      expect(sub.status).toBe('none');
    });

    it('failed payment attempt leaves user without Pro access', async () => {
      const failedUser = 'user_failed_attempt_33';
      const order = await createPaymentOrder({
        userId: failedUser,
        userEmail: 'failed@test.com',
        planId: 'pro',
        billingCycle: 'monthly'
      });

      // Gateway reports payment failure
      await processWebhookEvent({
        entity: 'event',
        event: 'payment.failed',
        created_at: 1718300000,
        payload: {
          payment: {
            entity: {
              id: 'pay_failedPayment001',
              order_id: order.orderId,
              amount: 19900,
              currency: 'INR',
              status: 'failed',
              error_description: 'Payment was declined by issuing bank'
            }
          }
        }
      } as any, 'evt_fail_01');

      const sub = await getAuthoritativeSubscription(failedUser);
      expect(sub.isPro).toBe(false);
      expect(sub.planId).toBe('free');
    });
  });

  // -------------------------------------------------------------
  // 5. Hardened Order Ownership, Amount, Currency & State Enforcement
  // -------------------------------------------------------------
  describe('5. Hardened Order Ownership, Amount, Currency & State Enforcement', () => {
    it('REJECTS unknown order ID even with a cryptographically valid HMAC signature', async () => {
      const unknownOrderId = 'order_unknownRecord9999';
      const paymentId = 'pay_validSigUnknownOrder1';
      const validSig = crypto
        .createHmac('sha256', TEST_KEY_SECRET)
        .update(`${unknownOrderId}|${paymentId}`)
        .digest('hex');

      await expect(verifyPayment({
        userId: 'user_attacker_001',
        userEmail: 'attacker@test.com',
        razorpay_order_id: unknownOrderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: validSig
      })).rejects.toThrow(PaymentVerificationError);

      const sub = await getAuthoritativeSubscription('user_attacker_001');
      expect(sub.isPro).toBe(false);
      expect(sub.planId).toBe('free');
    });

    it('REJECTS verification when authenticated user does not own the order', async () => {
      const victimOrder = await createPaymentOrder({
        userId: 'user_victim_101',
        userEmail: 'victim@test.com',
        planId: 'pro',
        billingCycle: 'yearly'
      });
      const paymentId = 'pay_stolenOrderAttempt1';
      const validSig = crypto
        .createHmac('sha256', TEST_KEY_SECRET)
        .update(`${victimOrder.orderId}|${paymentId}`)
        .digest('hex');

      await expect(verifyPayment({
        userId: 'user_attacker_102',
        userEmail: 'attacker@test.com',
        razorpay_order_id: victimOrder.orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: validSig
      })).rejects.toThrow(/ownership mismatch/i);

      const attackerSub = await getAuthoritativeSubscription('user_attacker_102');
      expect(attackerSub.isPro).toBe(false);
      expect(attackerSub.planId).toBe('free');
    });

    it('REJECTS verification when gateway payment amount mismatches stored order amount', async () => {
      // Monthly Pro order is 19900 paise, while default mock gateway returns 190800 paise
      const monthlyOrder = await createPaymentOrder({
        userId: 'user_amount_mismatch_1',
        userEmail: 'mismatch@test.com',
        planId: 'pro',
        billingCycle: 'monthly'
      });
      const paymentId = 'pay_wrongAmountAttempt1';
      const validSig = crypto
        .createHmac('sha256', TEST_KEY_SECRET)
        .update(`${monthlyOrder.orderId}|${paymentId}`)
        .digest('hex');

      await expect(verifyPayment({
        userId: 'user_amount_mismatch_1',
        userEmail: 'mismatch@test.com',
        razorpay_order_id: monthlyOrder.orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: validSig
      })).rejects.toThrow(/Amount mismatch/i);

      const sub = await getAuthoritativeSubscription('user_amount_mismatch_1');
      expect(sub.isPro).toBe(false);
    });

    it('REJECTS verification of an order in failed or refunded state', async () => {
      const refundedUser = 'user_refunded_state_1';
      const order = await createPaymentOrder({
        userId: refundedUser,
        userEmail: 'refunded@test.com',
        planId: 'pro',
        billingCycle: 'yearly'
      });

      await processWebhookEvent({
        entity: 'event',
        event: 'payment.failed',
        created_at: 1718300001,
        payload: {
          payment: {
            entity: {
              id: 'pay_failedFirst001',
              order_id: order.orderId,
              amount: 190800,
              currency: 'INR',
              status: 'failed',
              error_description: 'Declined'
            }
          }
        }
      } as any, 'evt_fail_state_guard_01');

      const retryPaymentId = 'pay_retryAfterFail001';
      const validSig = crypto
        .createHmac('sha256', TEST_KEY_SECRET)
        .update(`${order.orderId}|${retryPaymentId}`)
        .digest('hex');

      await expect(verifyPayment({
        userId: refundedUser,
        userEmail: 'refunded@test.com',
        razorpay_order_id: order.orderId,
        razorpay_payment_id: retryPaymentId,
        razorpay_signature: validSig
      })).rejects.toThrow(/invalid|current state|eligible/i);
    });

    it('REJECTS verification when payment_id is already associated with another order or user (409)', async () => {
      const userA = 'user_payment_reuse_A';
      const userB = 'user_payment_reuse_B';
      const sharedPaymentId = 'pay_reusedAcrossOrders001';

      const orderA = await createPaymentOrder({
        userId: userA,
        userEmail: 'a@folicue.ai',
        planId: 'pro',
        billingCycle: 'yearly'
      });
      const sigA = crypto
        .createHmac('sha256', TEST_KEY_SECRET)
        .update(`${orderA.orderId}|${sharedPaymentId}`)
        .digest('hex');
      await verifyPayment({
        userId: userA,
        userEmail: 'a@folicue.ai',
        razorpay_order_id: orderA.orderId,
        razorpay_payment_id: sharedPaymentId,
        razorpay_signature: sigA
      });

      const orderB = await createPaymentOrder({
        userId: userB,
        userEmail: 'b@folicue.ai',
        planId: 'pro',
        billingCycle: 'yearly'
      });
      const sigB = crypto
        .createHmac('sha256', TEST_KEY_SECRET)
        .update(`${orderB.orderId}|${sharedPaymentId}`)
        .digest('hex');

      await expect(verifyPayment({
        userId: userB,
        userEmail: 'b@folicue.ai',
        razorpay_order_id: orderB.orderId,
        razorpay_payment_id: sharedPaymentId,
        razorpay_signature: sigB
      })).rejects.toMatchObject({
        name: 'PaymentVerificationError',
        statusCode: 409
      });
    });

    it('REJECTS verification when Razorpay payment.order_id does not match transaction.orderId (400)', async () => {
      const order = await createPaymentOrder({
        userId: TEST_USER.uid,
        userEmail: TEST_USER.email,
        planId: 'pro',
        billingCycle: 'yearly'
      });
      const paymentId = 'pay_mismatchedOrder001';
      const sig = crypto
        .createHmac('sha256', TEST_KEY_SECRET)
        .update(`${order.orderId}|${paymentId}`)
        .digest('hex');

      mockFirestore.setNextPaymentOrderIdOverride('order_someOtherOrder999');

      await expect(verifyPayment({
        userId: TEST_USER.uid,
        userEmail: TEST_USER.email,
        razorpay_order_id: order.orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: sig
      })).rejects.toMatchObject({
        name: 'PaymentVerificationError',
        statusCode: 400
      });
    });
  });

  // -------------------------------------------------------------
  // 6. Durable Firestore Persistence & Fail-Closed Guarantees
  // -------------------------------------------------------------
  describe('6. Durable Firestore Persistence & Fail-Closed Guarantees', () => {
    it('rejects verifyPayment with 503 when Firestore is unavailable', async () => {
      const order = await createPaymentOrder({
        userId: TEST_USER.uid,
        userEmail: TEST_USER.email,
        planId: 'pro',
        billingCycle: 'yearly'
      });

      const paymentId = 'pay_dbUnavailable001';
      const validSig = crypto
        .createHmac('sha256', TEST_KEY_SECRET)
        .update(`${order.orderId}|${paymentId}`)
        .digest('hex');

      mockFirestore.setDbEnabled(false);

      await expect(verifyPayment({
        userId: TEST_USER.uid,
        userEmail: TEST_USER.email,
        razorpay_order_id: order.orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: validSig
      })).rejects.toMatchObject({
        name: 'PaymentVerificationError',
        statusCode: 503
      });

      mockFirestore.setDbEnabled(true);
      const persistedTx = mockFirestore.getDoc('transactions', order.orderId);
      expect(persistedTx?.status).toBe('created');
    });

    it('returns retryable 503 on Firestore commit failure, does not mark captured, and succeeds on retry', async () => {
      const retryUser = 'user_retry_persistence_01';
      const order = await createPaymentOrder({
        userId: retryUser,
        userEmail: 'retry@folicue.ai',
        planId: 'pro',
        billingCycle: 'yearly'
      });

      const paymentId = 'pay_retryCommit001';
      const validSig = crypto
        .createHmac('sha256', TEST_KEY_SECRET)
        .update(`${order.orderId}|${paymentId}`)
        .digest('hex');

      // Inject Firestore transaction failure
      mockFirestore.setFailNextWrite(true);

      await expect(verifyPayment({
        userId: retryUser,
        userEmail: 'retry@folicue.ai',
        razorpay_order_id: order.orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: validSig
      })).rejects.toMatchObject({
        name: 'PaymentVerificationError',
        statusCode: 503
      });

      // Entitlement and transaction MUST NOT be marked captured in Firestore or returned
      expect(mockFirestore.getDoc('transactions', order.orderId)?.status).toBe('created');
      const subAfterFailure = await getAuthoritativeSubscription(retryUser);
      expect(subAfterFailure.isPro).toBe(false);

      // Subsequent retry succeeds once Firestore recovers
      const retryResult = await verifyPayment({
        userId: retryUser,
        userEmail: 'retry@folicue.ai',
        razorpay_order_id: order.orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: validSig
      });

      expect(retryResult.success).toBe(true);
      expect(retryResult.status).toBe('captured');
      expect(mockFirestore.getDoc('transactions', order.orderId)?.status).toBe('captured');
      expect(mockFirestore.getDoc('subscriptions', retryUser)?.isPro).toBe(true);
    });

    it('rejects createPaymentOrder with 503 when Firestore write fails', async () => {
      mockFirestore.setFailNextWrite(true);

      await expect(createPaymentOrder({
        userId: TEST_USER.uid,
        userEmail: TEST_USER.email,
        planId: 'pro',
        billingCycle: 'monthly'
      })).rejects.toMatchObject({
        name: 'OrderCreationError',
        statusCode: 503
      });
    });

    it('persists Nursery tier accurately on webhook without downgrading to pro', async () => {
      const nurseryUser = 'user_nursery_webhook_01';
      const order = await createPaymentOrder({
        userId: nurseryUser,
        userEmail: 'nursery@folicue.ai',
        planId: 'nursery',
        billingCycle: 'monthly'
      });

      const result = await processWebhookEvent({
        entity: 'event',
        event: 'payment.captured',
        created_at: 1718400000,
        payload: {
          payment: {
            entity: {
              id: 'pay_nurseryWebhook001',
              order_id: order.orderId,
              amount: 129900,
              currency: 'INR',
              status: 'captured',
              notes: { userId: nurseryUser, planId: 'nursery', billingCycle: 'monthly' }
            }
          }
        }
      } as any, 'evt_nursery_01');

      expect(result.handled).toBe(true);
      expect(result.action).toBe('entitlement_activated');

      const sub = await getAuthoritativeSubscription(nurseryUser);
      expect(sub.isPro).toBe(true);
      expect(sub.planId).toBe('nursery');
      expect(mockFirestore.getDoc('subscriptions', nurseryUser)?.planId).toBe('nursery');
    });

    it('keeps failed webhook retryable: marks failed on commit error and succeeds on retry', async () => {
      const retryWebhookUser = 'user_webhook_retry_01';
      const order = await createPaymentOrder({
        userId: retryWebhookUser,
        userEmail: 'webhook-retry@folicue.ai',
        planId: 'pro',
        billingCycle: 'monthly'
      });

      const eventPayload: any = {
        entity: 'event',
        event: 'payment.captured',
        created_at: 1718500000,
        payload: {
          payment: {
            entity: {
              id: 'pay_webhookRetry001',
              order_id: order.orderId,
              amount: 19900,
              currency: 'INR',
              status: 'captured',
              notes: { userId: retryWebhookUser, planId: 'pro', billingCycle: 'monthly' }
            }
          }
        }
      };

      const eventId = 'evt_retry_after_failure_01';

      // Inject failure on the reconciliation transaction (2nd transaction) AFTER the event is claimed as 'processing'
      mockFirestore.setFailTransactionOnCall(2);
      await expect(processWebhookEvent(eventPayload, eventId)).rejects.toThrow(/Simulated Firestore/i);

      // Event must be marked 'failed' (retryable), NOT 'processed', and user must NOT be Pro
      expect(mockFirestore.getDoc('razorpayWebhookEvents', eventId)?.status).toBe('failed');
      const subAfterFailure = await getAuthoritativeSubscription(retryWebhookUser);
      expect(subAfterFailure.isPro).toBe(false);

      // Retry with the same eventId succeeds and marks 'processed'
      const retryResult = await processWebhookEvent(eventPayload, eventId);
      expect(retryResult.handled).toBe(true);
      expect(retryResult.duplicate).toBeUndefined();
      expect(retryResult.action).toBe('entitlement_activated');
      expect(mockFirestore.getDoc('razorpayWebhookEvents', eventId)?.status).toBe('processed');

      const subAfterRetry = await getAuthoritativeSubscription(retryWebhookUser);
      expect(subAfterRetry.isPro).toBe(true);

      // Third delivery is skipped as duplicate
      const duplicateResult = await processWebhookEvent(eventPayload, eventId);
      expect(duplicateResult.duplicate).toBe(true);
      expect(duplicateResult.action).toBe('skipped_duplicate');
    });

    it('rejects concurrent webhook delivery with 503 while an active processing lease is held', async () => {
      const eventId = 'evt_concurrent_lease_01';
      await mockFirestore.firebaseAdmin.adminDb!.collection('razorpayWebhookEvents').doc(eventId).set({
        event: 'payment.captured',
        status: 'processing',
        receivedAt: new Date().toISOString(),
        attempts: 1
      });

      await expect(processWebhookEvent({
        entity: 'event',
        event: 'payment.captured',
        created_at: 1718600000,
        payload: {
          payment: {
            entity: {
              id: 'pay_concurrent001',
              order_id: 'order_concurrent001',
              amount: 19900,
              currency: 'INR',
              status: 'captured',
              notes: { userId: 'user_concurrent_01', billingCycle: 'monthly' }
            }
          }
        }
      } as any, eventId)).rejects.toMatchObject({
        name: 'PaymentVerificationError',
        statusCode: 503
      });
    });
  });

  // -------------------------------------------------------------
  // 7. Strict Webhook Ledger Reconciliation
  // -------------------------------------------------------------
  describe('7. Strict Webhook Ledger Reconciliation', () => {
    it('REJECTS payment.captured webhook when no matching order document exists in ledger', async () => {
      const ghostUser = 'user_webhook_ghost_01';

      await expect(processWebhookEvent({
        entity: 'event',
        event: 'payment.captured',
        created_at: 1718700000,
        payload: {
          payment: {
            entity: {
              id: 'pay_ghost001',
              order_id: 'order_doesNotExistInLedger',
              amount: 190800,
              currency: 'INR',
              status: 'captured',
              notes: { userId: ghostUser, planId: 'pro', billingCycle: 'yearly' }
            }
          }
        }
      } as any, 'evt_ghost_order_01')).rejects.toMatchObject({
        name: 'PaymentVerificationError',
        statusCode: 404
      });

      const sub = await getAuthoritativeSubscription(ghostUser);
      expect(sub.isPro).toBe(false);
    });

    it('REJECTS payment.captured webhook when notes.userId mismatches stored order owner', async () => {
      const victimOrder = await createPaymentOrder({
        userId: TEST_USER.uid,
        userEmail: TEST_USER.email,
        planId: 'pro',
        billingCycle: 'monthly'
      });

      await expect(processWebhookEvent({
        entity: 'event',
        event: 'payment.captured',
        created_at: 1718700100,
        payload: {
          payment: {
            entity: {
              id: 'pay_spoofNotes001',
              order_id: victimOrder.orderId,
              amount: 19900,
              currency: 'INR',
              status: 'captured',
              notes: { userId: ATTACKER_USER.uid, billingCycle: 'monthly' }
            }
          }
        }
      } as any, 'evt_owner_mismatch_01')).rejects.toMatchObject({
        name: 'PaymentVerificationError',
        statusCode: 403
      });

      const attackerSub = await getAuthoritativeSubscription(ATTACKER_USER.uid);
      expect(attackerSub.isPro).toBe(false);
    });

    it('REJECTS payment.captured webhook when captured amount or currency mismatches stored order', async () => {
      const user = 'user_webhook_amount_check';
      const order = await createPaymentOrder({
        userId: user,
        userEmail: 'amount@folicue.ai',
        planId: 'nursery',
        billingCycle: 'monthly'
      });

      // Underpaid amount
      await expect(processWebhookEvent({
        entity: 'event',
        event: 'payment.captured',
        created_at: 1718700200,
        payload: {
          payment: {
            entity: {
              id: 'pay_underpaidWebhook001',
              order_id: order.orderId,
              amount: 19900, // pro monthly instead of 129900 nursery
              currency: 'INR',
              status: 'captured',
              notes: { userId: user }
            }
          }
        }
      } as any, 'evt_amount_mismatch_01')).rejects.toMatchObject({
        name: 'PaymentVerificationError',
        statusCode: 400
      });

      // Wrong currency
      await expect(processWebhookEvent({
        entity: 'event',
        event: 'payment.captured',
        created_at: 1718700300,
        payload: {
          payment: {
            entity: {
              id: 'pay_wrongCurrencyWebhook001',
              order_id: order.orderId,
              amount: 129900,
              currency: 'USD',
              status: 'captured',
              notes: { userId: user }
            }
          }
        }
      } as any, 'evt_currency_mismatch_01')).rejects.toMatchObject({
        name: 'PaymentVerificationError',
        statusCode: 400
      });

      expect(mockFirestore.getDoc('transactions', order.orderId)?.status).toBe('created');
      expect((await getAuthoritativeSubscription(user)).isPro).toBe(false);
    });

    it('REJECTS payment in authorized (uncaptured) state and does not grant access', async () => {
      const authOnlyUser = 'user_authorized_not_captured_01';
      const order = await createPaymentOrder({
        userId: authOnlyUser,
        userEmail: 'authonly@folicue.ai',
        planId: 'pro',
        billingCycle: 'yearly'
      });

      const paymentId = 'pay_authorizedOnly001';
      const validSig = crypto
        .createHmac('sha256', TEST_KEY_SECRET)
        .update(`${order.orderId}|${paymentId}`)
        .digest('hex');

      mockFirestore.setNextPaymentStatus('authorized');

      await expect(verifyPayment({
        userId: authOnlyUser,
        userEmail: 'authonly@folicue.ai',
        razorpay_order_id: order.orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: validSig
      })).rejects.toMatchObject({
        name: 'PaymentVerificationError',
        statusCode: 409
      });

      expect(mockFirestore.getDoc('transactions', order.orderId)?.status).toBe('created');
      const sub = await getAuthoritativeSubscription(authOnlyUser);
      expect(sub.isPro).toBe(false);
    });
  });

  // -------------------------------------------------------------
  // 8. Partial vs Full Refund Tracking & Durable Revocation
  // -------------------------------------------------------------
  describe('8. Partial vs Full Refund Tracking & Durable Revocation', () => {
    it('records partial refund on transaction ledger without revoking active subscription, then revokes when cumulative refunds reach full amount', async () => {
      const user = 'user_partial_refund_01';
      const paymentId = 'pay_partialRefundTest001';
      const order = await createPaymentOrder({
        userId: user,
        userEmail: 'partial@folicue.ai',
        planId: 'pro',
        billingCycle: 'monthly'
      });

      // Capture payment via webhook (19900 paise)
      await processWebhookEvent({
        entity: 'event',
        event: 'payment.captured',
        created_at: 1718800000,
        payload: {
          payment: {
            entity: {
              id: paymentId,
              order_id: order.orderId,
              amount: 19900,
              currency: 'INR',
              status: 'captured',
              notes: { userId: user, billingCycle: 'monthly' }
            }
          }
        }
      } as any, 'evt_partial_capture_01');

      // Partial refund #1: 10000 paise out of 19900
      const partialRes = await processWebhookEvent({
        entity: 'event',
        event: 'refund.processed',
        created_at: 1718800100,
        payload: {
          refund: {
            entity: {
              id: 'rfnd_partial_01',
              payment_id: paymentId,
              amount: 10000,
              currency: 'INR',
              status: 'processed'
            }
          }
        }
      } as any, 'evt_partial_refund_01');

      expect(partialRes.action).toBe('partial_refund_recorded');
      const txAfterPartial = mockFirestore.getDoc('transactions', order.orderId);
      expect(txAfterPartial?.status).toBe('partially_refunded');
      expect(txAfterPartial?.refundId).toBe('rfnd_partial_01');
      expect(txAfterPartial?.refundIds).toEqual(['rfnd_partial_01']);
      expect(txAfterPartial?.refundedAmountPaise).toBe(10000);
      expect(txAfterPartial?.refundHistory).toHaveLength(1);
      expect(mockFirestore.getDoc('refunds', 'rfnd_partial_01')?.status).toBe('processed');
      expect(mockFirestore.getDoc('refunds', 'rfnd_partial_01')?.orderId).toBe(order.orderId);
      expect(mockFirestore.getDoc('refunds', 'rfnd_partial_01')?.amountPaise).toBe(10000);

      // Subscription MUST still be active after partial refund
      const subAfterPartial = await getAuthoritativeSubscription(user);
      expect(subAfterPartial.isPro).toBe(true);
      expect(subAfterPartial.status).toBe('active');

      // Partial refund #2: remaining 9900 paise -> cumulative 19900 = full refund
      const finalRes = await processWebhookEvent({
        entity: 'event',
        event: 'refund.processed',
        created_at: 1718800200,
        payload: {
          refund: {
            entity: {
              id: 'rfnd_partial_02',
              payment_id: paymentId,
              amount: 9900,
              currency: 'INR',
              status: 'processed'
            }
          }
        }
      } as any, 'evt_partial_refund_02');

      expect(finalRes.action).toBe('refund_processed');
      const txAfterFull = mockFirestore.getDoc('transactions', order.orderId);
      expect(txAfterFull?.status).toBe('refunded');
      expect(txAfterFull?.refundId).toBe('rfnd_partial_02');
      expect(txAfterFull?.refundIds).toEqual(['rfnd_partial_01', 'rfnd_partial_02']);
      expect(txAfterFull?.refundedAmountPaise).toBe(19900);
      expect(txAfterFull?.refundHistory).toHaveLength(2);
      expect(mockFirestore.getDoc('refunds', 'rfnd_partial_02')?.status).toBe('processed');
      expect(mockFirestore.getDoc('refunds', 'rfnd_partial_02')?.orderId).toBe(order.orderId);
      expect(mockFirestore.getDoc('refunds', 'rfnd_partial_02')?.amountPaise).toBe(9900);

      // Subscription is now revoked
      const subAfterFull = await getAuthoritativeSubscription(user);
      expect(subAfterFull.isPro).toBe(false);
      expect(subAfterFull.status).toBe('canceled');
    });

    it('does not revoke a newer active subscription when an older payment is fully refunded', async () => {
      const user = 'user_older_payment_refund_01';
      const oldOrder = await createPaymentOrder({
        userId: user,
        userEmail: 'renew@folicue.ai',
        planId: 'pro',
        billingCycle: 'monthly'
      });

      await processWebhookEvent({
        entity: 'event',
        event: 'payment.captured',
        created_at: 1718900000,
        payload: {
          payment: {
            entity: {
              id: 'pay_oldPayment001',
              order_id: oldOrder.orderId,
              amount: 19900,
              currency: 'INR',
              status: 'captured',
              notes: { userId: user, billingCycle: 'monthly' }
            }
          }
        }
      } as any, 'evt_old_capture_01');

      const newOrder = await createPaymentOrder({
        userId: user,
        userEmail: 'renew@folicue.ai',
        planId: 'nursery',
        billingCycle: 'monthly'
      });

      await processWebhookEvent({
        entity: 'event',
        event: 'payment.captured',
        created_at: 1718900100,
        payload: {
          payment: {
            entity: {
              id: 'pay_newPayment002',
              order_id: newOrder.orderId,
              amount: 129900,
              currency: 'INR',
              status: 'captured',
              notes: { userId: user, planId: 'nursery', billingCycle: 'monthly' }
            }
          }
        }
      } as any, 'evt_new_capture_02');

      // Refund the OLD payment
      await processWebhookEvent({
        entity: 'event',
        event: 'refund.processed',
        created_at: 1718900200,
        payload: {
          refund: {
            entity: {
              id: 'rfnd_old_01',
              payment_id: 'pay_oldPayment001',
              amount: 19900,
              currency: 'INR',
              status: 'processed'
            }
          }
        }
      } as any, 'evt_refund_old_01');

      expect(mockFirestore.getDoc('transactions', oldOrder.orderId)?.status).toBe('refunded');
      // Newer Nursery subscription must remain active
      const currentSub = await getAuthoritativeSubscription(user);
      expect(currentSub.isPro).toBe(true);
      expect(currentSub.planId).toBe('nursery');
      expect(currentSub.paymentId).toBe('pay_newPayment002');
    });
  });

  // -------------------------------------------------------------
  // 9. Durable & Idempotent Order Creation
  // -------------------------------------------------------------
  describe('9. Durable & Idempotent Order Creation', () => {
    it('returns the exact same order on retry with the same idempotencyKey without creating a duplicate', async () => {
      const user = 'user_idempotent_order_01';
      const idemKey = 'idem_checkout_attempt_abc123';

      const first = await createPaymentOrder({
        userId: user,
        userEmail: 'idem@folicue.ai',
        planId: 'pro',
        billingCycle: 'monthly',
        idempotencyKey: idemKey
      });

      const second = await createPaymentOrder({
        userId: user,
        userEmail: 'idem@folicue.ai',
        planId: 'pro',
        billingCycle: 'monthly',
        idempotencyKey: idemKey
      });

      expect(second.orderId).toBe(first.orderId);
      expect(second.amount).toBe(19900);

      const attemptId = crypto
        .createHash('sha256')
        .update(`${user}:${idemKey}`)
        .digest('hex')
        .slice(0, 32);
      expect(mockFirestore.getDoc('order_attempts', attemptId)?.status).toBe('created');
      expect(mockFirestore.getDoc('order_attempts', attemptId)?.orderId).toBe(first.orderId);
    });

    it('rejects idempotencyKey reuse with different plan or billingCycle (409)', async () => {
      const user = 'user_idempotent_conflict_01';
      const idemKey = 'idem_conflict_key_001';

      await createPaymentOrder({
        userId: user,
        userEmail: 'conflict@folicue.ai',
        planId: 'pro',
        billingCycle: 'monthly',
        idempotencyKey: idemKey
      });

      await expect(createPaymentOrder({
        userId: user,
        userEmail: 'conflict@folicue.ai',
        planId: 'nursery',
        billingCycle: 'monthly',
        idempotencyKey: idemKey
      })).rejects.toMatchObject({
        name: 'OrderCreationError',
        statusCode: 409
      });
    });

    it('marks order_attempts as failed and throws 503 if durable Firestore commit fails after Razorpay call', async () => {
      const user = 'user_order_persist_fail_01';
      const idemKey = 'idem_persist_fail_001';

      mockFirestore.setFailNextBatchCommit(true);

      await expect(createPaymentOrder({
        userId: user,
        userEmail: 'fail@folicue.ai',
        planId: 'pro',
        billingCycle: 'yearly',
        idempotencyKey: idemKey
      })).rejects.toMatchObject({
        name: 'OrderCreationError',
        statusCode: 503
      });

      const attemptId = crypto
        .createHash('sha256')
        .update(`${user}:${idemKey}`)
        .digest('hex')
        .slice(0, 32);
      expect(mockFirestore.getDoc('order_attempts', attemptId)?.status).toBe('failed');
    });
  });

  // -------------------------------------------------------------
  // 10. Webhook Lifecycle Coverage, Missing Event ID & Billing Period
  // -------------------------------------------------------------
  describe('10. Webhook Lifecycle Coverage, Missing Event ID & Billing Period', () => {
    it('handles refund.created and refund.failed explicitly without revoking subscription', async () => {
      const createdRes = await processWebhookEvent({
        entity: 'event',
        event: 'refund.created',
        created_at: 1719000000,
        payload: {
          refund: {
            entity: {
              id: 'rfnd_lifecycle_01',
              payment_id: 'pay_lifecycle_01',
              amount: 19900,
              currency: 'INR',
              status: 'created'
            }
          }
        }
      } as any, 'evt_refund_created_01');

      expect(createdRes.action).toBe('refund_created_recorded');
      expect(mockFirestore.getDoc('refunds', 'rfnd_lifecycle_01')?.status).toBe('created');

      const failedRes = await processWebhookEvent({
        entity: 'event',
        event: 'refund.failed',
        created_at: 1719000100,
        payload: {
          refund: {
            entity: {
              id: 'rfnd_lifecycle_01',
              payment_id: 'pay_lifecycle_01',
              amount: 19900,
              currency: 'INR',
              status: 'failed'
            }
          }
        }
      } as any, 'evt_refund_failed_01');

      expect(failedRes.action).toBe('refund_failed_recorded');
      expect(mockFirestore.getDoc('refunds', 'rfnd_lifecycle_01')?.status).toBe('failed');
    });

    it('rejects webhooks missing x-razorpay-event-id (400)', async () => {
      await expect(processWebhookEvent({
        entity: 'event',
        event: 'payment.captured',
        created_at: 1719000200,
        payload: {}
      } as any, '')).rejects.toMatchObject({
        name: 'PaymentVerificationError',
        statusCode: 400
      });
    });

    it('computes calendar-aware billing period end with end-of-month clamping', () => {
      const jan31 = new Date('2026-01-31T10:00:00.000Z');
      const monthlyEnd = computeBillingPeriodEnd(jan31, 'monthly');
      expect(monthlyEnd.toISOString()).toBe('2026-02-28T10:00:00.000Z');

      const leapFeb29 = new Date('2024-02-29T12:00:00.000Z');
      const yearlyEnd = computeBillingPeriodEnd(leapFeb29, 'yearly');
      expect(yearlyEnd.toISOString()).toBe('2025-02-28T12:00:00.000Z');
    });

    it('completes full 7-step lifecycle: order -> verify -> atomic payment/tx/sub commit -> webhook reconciliation -> authoritative refresh', async () => {
      const user = 'user_full_lifecycle_e2e';
      const idemKey = 'idem_e2e_lifecycle_01';

      // 1. Create order
      const order = await createPaymentOrder({
        userId: user,
        userEmail: 'e2e@folicue.ai',
        planId: 'pro',
        billingCycle: 'yearly',
        idempotencyKey: idemKey
      });
      expect(order.orderId).toMatch(/^order_/);
      expect(order.amount).toBe(190800);

      // 3-5. Verify payment, reconcile, and commit atomically (transactions + payments + subscriptions + users)
      const paymentId = 'pay_e2eLifecycle001';
      const validSig = crypto
        .createHmac('sha256', TEST_KEY_SECRET)
        .update(`${order.orderId}|${paymentId}`)
        .digest('hex');

      const verifyRes = await verifyPayment({
        userId: user,
        userEmail: 'e2e@folicue.ai',
        razorpay_order_id: order.orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: validSig
      });
      expect(verifyRes.success).toBe(true);
      expect(verifyRes.status).toBe('captured');

      expect(mockFirestore.getDoc('transactions', order.orderId)?.status).toBe('captured');
      expect(mockFirestore.getDoc('payments', paymentId)?.status).toBe('captured');
      expect(mockFirestore.getDoc('payments', paymentId)?.orderId).toBe(order.orderId);
      expect(mockFirestore.getDoc('subscriptions', user)?.isPro).toBe(true);
      expect(mockFirestore.getDoc('subscriptions', user)?.currentPeriodStart).toBeDefined();
      expect(mockFirestore.getDoc('subscriptions', user)?.currentPeriodEnd).toBeDefined();

      // 6. Webhook reconciliation (payment.captured arrives after verifyPayment)
      const webhookRes = await processWebhookEvent({
        entity: 'event',
        event: 'payment.captured',
        created_at: 1719100000,
        payload: {
          payment: {
            entity: {
              id: paymentId,
              order_id: order.orderId,
              amount: 190800,
              currency: 'INR',
              status: 'captured',
              notes: { userId: user, billingCycle: 'yearly' }
            }
          }
        }
      } as any, 'evt_e2e_reconcile_01');
      expect(webhookRes.handled).toBe(true);
      expect(mockFirestore.getDoc('razorpayWebhookEvents', 'evt_e2e_reconcile_01')?.status).toBe('processed');

      // 7. Authoritative subscription refresh
      const authSub = await getAuthoritativeSubscription(user);
      expect(authSub.isPro).toBe(true);
      expect(authSub.planId).toBe('pro');
      expect(authSub.paymentId).toBe(paymentId);
    });
  });
});
