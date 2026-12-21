/**
 * Server-Side Razorpay Payment Engine & State Machine
 * Enforces cryptographic verification, server-authoritative entitlements,
 * database idempotency, and anti-tamper security.
 */

import crypto from 'crypto';
import Razorpay from 'razorpay';
import { 
  ServerTransaction, 
  UserSubscriptionState, 
  PaymentStatus,
  BillingCycle 
} from '../types/payment';
import { 
  CANONICAL_PLANS, 
  CANONICAL_PLAN_BY_TIER,
  CreateOrderInputSchema, 
  VerifyPaymentInputSchema,
  RazorpayWebhookEvent
} from '../services/paymentSchemas';
import { firebaseAdmin } from '../services/firebase-admin';
import {
  PaymentRuleError,
  verifyRazorpayPaymentSignature,
  validateStoredTransactionForVerification,
  reconcileGatewayPayment
} from './paymentRules';

// Custom Error classes
export class PaymentVerificationError extends Error {
  constructor(message: string, public statusCode: number = 400) {
    super(message);
    this.name = 'PaymentVerificationError';
  }
}

export class OrderCreationError extends Error {
  constructor(message: string, public statusCode: number = 400) {
    super(message);
    this.name = 'OrderCreationError';
  }
}

// In-Memory Read-Through Cache (Firestore is the authoritative durable ledger)
const memoryTransactions = new Map<string, ServerTransaction>();
const memorySubscriptions = new Map<string, UserSubscriptionState>();

/**
 * Initializes official Razorpay SDK client with safe environment validation.
 */
export function getRazorpayClient(): Razorpay | null {
  if (
    process.env.NODE_ENV !== 'production' &&
    process.env.E2E_TEST_MODE === 'true' &&
    (globalThis as any).__E2E_RAZORPAY_MOCK__
  ) {
    return (globalThis as any).__E2E_RAZORPAY_MOCK__ as Razorpay;
  }

  const keyId = process.env.RAZORPAY_KEY_ID || process.env.VITE_RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;

  if (!keyId || !keySecret) {
    return null;
  }

  try {
    return new Razorpay({
      key_id: keyId,
      key_secret: keySecret
    });
  } catch (err) {
    console.error('Failed to construct Razorpay SDK client:', err);
    return null;
  }
}

/**
 * Consistent calendar-aware billing period calculation (UTC).
 * Clamps end-of-month dates (e.g. Jan 31 + 1 month -> Feb 28/29).
 */
export function computeBillingPeriodEnd(startDate: Date, billingCycle: BillingCycle): Date {
  const end = new Date(startDate.getTime());
  const targetMonth = end.getUTCMonth() + (billingCycle === 'yearly' ? 12 : 1);
  const day = end.getUTCDate();
  end.setUTCDate(1);
  end.setUTCMonth(targetMonth);
  const maxDay = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate();
  end.setUTCDate(Math.min(day, maxDay));
  return end;
}

/**
 * Creates an authoritative Razorpay Order for an authenticated user.
 * Pricing is strictly determined by server-side canonical plans.
 */
const ORDER_ATTEMPT_LEASE_MS = 30_000;

export async function createPaymentOrder(params: {
  userId: string;
  userEmail: string;
  planId: 'pro' | 'nursery';
  billingCycle: BillingCycle;
  idempotencyKey?: string;
}): Promise<{
  orderId: string;
  amount: number;       // in paise
  currency: 'INR';
  keyId: string;
  planId: 'pro' | 'nursery';
  billingCycle: BillingCycle;
  notes: Record<string, string>;
}> {
  const validation = CreateOrderInputSchema.safeParse({
    planId: params.planId,
    billingCycle: params.billingCycle
  });

  if (!validation.success) {
    const errorDetails = validation.error.issues 
      ? validation.error.issues.map(e => e.message).join(', ') 
      : 'Invalid order request payload';
    throw new OrderCreationError(errorDetails);
  }

  const { planId, billingCycle } = validation.data;
  const planConfig = CANONICAL_PLAN_BY_TIER[planId];
  const pricingConfig = planConfig.pricing[billingCycle];
  const amountPaise = pricingConfig.amountPaiseINR;
  const amountMajor = pricingConfig.amountINR;

  const keyId = process.env.RAZORPAY_KEY_ID || process.env.VITE_RAZORPAY_KEY_ID || '';
  if (!keyId) {
    throw new OrderCreationError('Payment Gateway Key ID is not configured on the server.', 500);
  }

  const notes: Record<string, string> = {
    userId: params.userId,
    userEmail: params.userEmail,
    planId,
    billingCycle: String(billingCycle),
    platform: 'folicue_web'
  };

  const db = firebaseAdmin?.adminDb;
  if (!db) {
    throw new OrderCreationError(
      'Payment database is temporarily unavailable. Please try again shortly.',
      503
    );
  }

  const razorpay = getRazorpayClient();
  if (!razorpay) {
    throw new OrderCreationError(
      'Razorpay credentials (RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET) must be set in environment variables.',
      503
    );
  }

  // Application-level idempotency key: scoped per user and recorded durably in Firestore
  // BEFORE calling Razorpay so lost responses or retries never create duplicate orders.
  const rawKey = params.idempotencyKey?.trim();
  const attemptId = rawKey
    ? crypto.createHash('sha256').update(`${params.userId}:${rawKey}`).digest('hex').slice(0, 32)
    : `auto_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
  const attemptRef = db.collection('order_attempts').doc(attemptId);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  let existingOrderToReturn: ServerTransaction | null = null;
  try {
    await db.runTransaction(async (tx) => {
      const attemptDoc = await tx.get(attemptRef);
      if (attemptDoc.exists && rawKey) {
        const prev = attemptDoc.data() as {
          status?: string;
          orderId?: string;
          planId?: string;
          billingCycle?: string;
          amountPaise?: number;
          startedAt?: string;
        };

        if (
          prev.planId !== planId ||
          prev.billingCycle !== billingCycle ||
          prev.amountPaise !== amountPaise
        ) {
          throw new OrderCreationError(
            'Idempotency key cannot be reused with different plan or billing cycle parameters.',
            409
          );
        }

        if (prev.status === 'created' && prev.orderId) {
          const txDoc = await tx.get(db.collection('transactions').doc(prev.orderId));
          if (txDoc.exists) {
            const storedTx = txDoc.data() as ServerTransaction;
            if (storedTx.status === 'created') {
              existingOrderToReturn = storedTx;
              return;
            }
          }
        }

        if (prev.status === 'in_progress' && prev.startedAt) {
          const startedMs = new Date(prev.startedAt).getTime();
          if (!Number.isNaN(startedMs) && nowMs - startedMs < ORDER_ATTEMPT_LEASE_MS) {
            throw new OrderCreationError(
              'An order creation request with this idempotency key is already in progress.',
              409
            );
          }
        }
      }

      tx.set(
        attemptRef,
        {
          attemptId,
          idempotencyKey: rawKey || null,
          userId: params.userId,
          planId,
          billingCycle,
          amountPaise,
          status: 'in_progress',
          startedAt: nowIso
        },
        { merge: true }
      );
    });
  } catch (err: any) {
    if (err instanceof OrderCreationError) throw err;
    console.error('Failed to persist order-creation attempt in Firestore:', err);
    throw new OrderCreationError(
      'Payment database is temporarily unavailable while initializing order. Please try again.',
      503
    );
  }

  if (existingOrderToReturn) {
    const reused: ServerTransaction = existingOrderToReturn;
    return {
      orderId: reused.orderId,
      amount: reused.amountPaise,
      currency: 'INR',
      keyId,
      planId,
      billingCycle: reused.billingCycle,
      notes
    };
  }

  let razorpayOrderId: string;
  const receipt = rawKey
    ? `rcpt_${attemptId.slice(0, 28)}`
    : `rcpt_${crypto.randomUUID().replace(/-/g, '').slice(0, 28)}`;

  const createPayload = {
    amount: amountPaise,
    currency: 'INR',
    receipt,
    notes
  };

  const isRateLimitError = (err: any): boolean => {
    const status = Number(err?.statusCode || err?.status || 0);
    const desc = String(err?.error?.description || err?.message || '').toLowerCase();
    return status === 429 || desc.includes('too many requests') || desc.includes('rate limit');
  };

  try {
    const order: any = await razorpay.orders.create(createPayload);
    razorpayOrderId = String(order.id);
  } catch (firstErr: any) {
    if (isRateLimitError(firstErr)) {
      await new Promise((resolve) => setTimeout(resolve, 800));
      try {
        const retryOrder: any = await razorpay.orders.create(createPayload);
        razorpayOrderId = String(retryOrder.id);
      } catch (retryErr: any) {
        // Durable rate-limit fallback: search Firestore transactions (works across restarts & instances)
        const fifteenMinsAgo = Date.now() - 15 * 60 * 1000;
        let reusable: ServerTransaction | undefined;
        try {
          const snap = await db
            .collection('transactions')
            .where('userId', '==', params.userId)
            .get();
          const candidates = snap.docs
            .map((d) => d.data() as ServerTransaction)
            .filter(
              (tx) =>
                tx.planId === planId &&
                tx.billingCycle === billingCycle &&
                tx.amountPaise === amountPaise &&
                tx.status === 'created' &&
                new Date(tx.createdAt).getTime() >= fifteenMinsAgo
            )
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
          reusable = candidates[0];
        } catch (lookupErr) {
          console.warn('Firestore rate-limit fallback lookup failed:', lookupErr);
        }

        if (reusable) {
          await attemptRef
            .set(
              {
                status: 'created',
                orderId: reusable.orderId,
                reusedFromRateLimit: true,
                completedAt: new Date().toISOString()
              },
              { merge: true }
            )
            .catch(() => {});

          return {
            orderId: reusable.orderId,
            amount: reusable.amountPaise,
            currency: 'INR',
            keyId,
            planId,
            billingCycle: reusable.billingCycle,
            notes
          };
        }

        await attemptRef
          .set(
            {
              status: 'failed',
              error: 'rate_limited',
              failedAt: new Date().toISOString()
            },
            { merge: true }
          )
          .catch(() => {});

        console.error(
          JSON.stringify({
            event: 'payment.order_creation_rate_limited',
            userId: params.userId,
            planId,
            billingCycle,
            statusCode: retryErr?.statusCode || 429,
            gatewayCode: retryErr?.error?.code || null,
            message: retryErr?.error?.description || retryErr?.message || 'Rate limited'
          })
        );
        throw new OrderCreationError(
          'Payment gateway is temporarily busy. Please wait a few seconds and try again.',
          429
        );
      }
    } else {
      await attemptRef
        .set(
          {
            status: 'failed',
            error: 'gateway_error',
            failedAt: new Date().toISOString()
          },
          { merge: true }
        )
        .catch(() => {});

      console.error(
        JSON.stringify({
          event: 'payment.order_creation_gateway_error',
          userId: params.userId,
          planId,
          billingCycle,
          statusCode: firstErr?.statusCode || 502,
          gatewayCode: firstErr?.error?.code || null,
          message: firstErr?.error?.description || firstErr?.message || 'Gateway error'
        })
      );
      throw new OrderCreationError(
        'Unable to initialize payment order with the gateway. Please try again.',
        502
      );
    }
  }

  const newTransaction: ServerTransaction = {
    id: `tx_${razorpayOrderId}`,
    userId: params.userId,
    userEmail: params.userEmail,
    orderId: razorpayOrderId,
    razorpayOrderId,
    planId,
    planName: planConfig.name,
    billingCycle,
    amount: amountMajor,
    amountPaise,
    currency: 'INR',
    status: 'created',
    createdAt: new Date().toISOString()
  };

  // Persist transaction AND mark attempt 'created' atomically in Firestore before returning
  try {
    const batch = db.batch();
    batch.set(db.collection('transactions').doc(razorpayOrderId), {
      ...newTransaction,
      idempotencyKey: rawKey || null,
      attemptId,
      serverTimestamp: new Date()
    });
    batch.set(
      attemptRef,
      {
        status: 'created',
        orderId: razorpayOrderId,
        completedAt: new Date().toISOString()
      },
      { merge: true }
    );
    await batch.commit();
  } catch (err) {
    await attemptRef
      .set(
        {
          status: 'failed',
          orderId: razorpayOrderId,
          error: 'firestore_persist_failed',
          failedAt: new Date().toISOString()
        },
        { merge: true }
      )
      .catch(() => {});
    console.error('Failed to persist order to Firestore:', err);
    throw new OrderCreationError(
      'Payment database write failed while creating order. Please try again.',
      503
    );
  }

  // Update in-memory read-through cache only after durable Firestore commit succeeds
  memoryTransactions.set(razorpayOrderId, newTransaction);

  return {
    orderId: razorpayOrderId,
    amount: amountPaise,
    currency: 'INR',
    keyId,
    planId,
    billingCycle,
    notes
  };
}

/**
 * Shared atomic payment reconciliation service used by BOTH verifyPayment() and
 * processWebhookEvent(). Ensures neither path independently invents a subscription
 * and handles out-of-order delivery (webhook-first or verify-first) idempotently.
 */
async function reconcileCapturedPayment(params: {
  db: FirebaseFirestore.Firestore;
  orderId: string;
  paymentId: string;
  userId: string;
  signature?: string;
  paymentMethod?: string;
  webhookConfirmed?: boolean;
  webhookEventRef?: FirebaseFirestore.DocumentReference;
}): Promise<{
  transaction: ServerTransaction;
  subscription: UserSubscriptionState;
  alreadyCaptured: boolean;
}> {
  const { db, orderId, paymentId, userId, signature, paymentMethod, webhookConfirmed, webhookEventRef } = params;
  const txRef = db.collection('transactions').doc(orderId);
  const paymentRef = db.collection('payments').doc(paymentId);
  const subRef = db.collection('subscriptions').doc(userId);
  const userRef = db.collection('users').doc(userId);

  const nowDate = new Date();
  const nowIso = nowDate.toISOString();

  const result = await db.runTransaction(async (tx) => {
    const latestDoc = await tx.get(txRef);
    if (!latestDoc.exists) {
      throw new PaymentVerificationError(
        `Order record ${orderId} not found during reconciliation.`,
        404
      );
    }

    const latestTx = latestDoc.data() as ServerTransaction;
    if (latestTx.userId !== userId) {
      throw new PaymentVerificationError(
        'Order ownership mismatch: this order belongs to a different account.',
        403
      );
    }

    if (latestTx.planId !== 'pro' && latestTx.planId !== 'nursery') {
      throw new PaymentVerificationError('Invalid plan tier on stored order record.', 400);
    }
    if (latestTx.billingCycle !== 'monthly' && latestTx.billingCycle !== 'yearly') {
      throw new PaymentVerificationError('Invalid billing cycle on stored order record.', 400);
    }

    const planTier = latestTx.planId;
    const billingCycle = latestTx.billingCycle;
    const planConfig = CANONICAL_PLAN_BY_TIER[planTier];

    const existingPaymentDoc = await tx.get(paymentRef);
    if (existingPaymentDoc.exists) {
      const existingPayment = existingPaymentDoc.data() as { orderId?: string; userId?: string };
      if (
        (existingPayment.orderId && existingPayment.orderId !== latestTx.orderId) ||
        (existingPayment.userId && existingPayment.userId !== userId)
      ) {
        throw new PaymentVerificationError(
          'Payment ID is already associated with another order or user.',
          409
        );
      }
    }

    if (latestTx.status === 'captured') {
      if (latestTx.paymentId && latestTx.paymentId !== paymentId) {
        throw new PaymentVerificationError(
          'Order has already been captured with a different payment ID.',
          409
        );
      }
      const existingSubDoc = await tx.get(subRef);
      const existingSub: UserSubscriptionState = existingSubDoc.exists
        ? (existingSubDoc.data() as UserSubscriptionState)
        : {
            status: 'active',
            planId: planTier,
            planName: planConfig.name,
            billingCycle,
            paymentId,
            orderId,
            subscribedAt: latestTx.capturedAt || nowIso,
            expiresAt: computeBillingPeriodEnd(nowDate, billingCycle).toISOString(),
            isPro: true
          };

      if (webhookEventRef) {
        tx.set(
          webhookEventRef,
          { status: 'processed', processedAt: nowIso, lastError: null },
          { merge: true }
        );
      }
      return { transaction: latestTx, subscription: existingSub, alreadyCaptured: true };
    }

    if (latestTx.status !== 'created' && latestTx.status !== 'pending') {
      throw new PaymentVerificationError(
        `Order is not eligible for verification in its current state: ${latestTx.status}`,
        409
      );
    }

    const expiresAtIso = computeBillingPeriodEnd(nowDate, billingCycle).toISOString();
    const resolvedMethod = paymentMethod || latestTx.method;

    const updatedTransaction: ServerTransaction = {
      ...latestTx,
      id: latestTx.id || `tx_${orderId}`,
      orderId: latestTx.orderId || orderId,
      razorpayOrderId: latestTx.razorpayOrderId || orderId,
      paymentId,
      ...(signature ? { signatureVerified: true } : {}),
      status: 'captured',
      ...(resolvedMethod ? { method: resolvedMethod } : {}),
      capturedAt: nowIso,
      verifiedAt: nowIso
    };

    const newSubscription: UserSubscriptionState = {
      status: 'active',
      planId: planTier,
      planName: planConfig.name,
      billingCycle,
      paymentId,
      orderId,
      subscribedAt: nowIso,
      expiresAt: expiresAtIso,
      isPro: true
    };

    const txCapturePatch: Record<string, any> = {
      status: 'captured',
      paymentId,
      ...(signature ? { signatureVerified: true } : {}),
      ...(resolvedMethod ? { method: resolvedMethod } : {}),
      ...(webhookConfirmed ? { webhookConfirmed: true } : {}),
      capturedAt: nowIso,
      verifiedAt: nowIso,
      verifiedTimestamp: new Date()
    };

    tx.set(txRef, txCapturePatch, { merge: true });

    if (!existingPaymentDoc.exists) {
      tx.set(paymentRef, {
        userId,
        orderId,
        amountPaise: latestTx.amountPaise,
        currency: 'INR',
        status: 'captured',
        ...(resolvedMethod ? { method: resolvedMethod } : {}),
        ...(webhookConfirmed ? { webhookConfirmed: true } : {}),
        capturedAt: nowIso
      });
    }

    tx.set(
      subRef,
      {
        ...newSubscription,
        currentPeriodStart: nowIso,
        currentPeriodEnd: expiresAtIso,
        ...(webhookConfirmed ? { webhookConfirmed: true } : {}),
        updatedTimestamp: new Date()
      },
      { merge: true }
    );

    tx.set(
      userRef,
      {
        subscription: newSubscription,
        isPro: true,
        entitlementExpiresAt: expiresAtIso
      },
      { merge: true }
    );

    if (webhookEventRef) {
      tx.set(
        webhookEventRef,
        { status: 'processed', processedAt: nowIso, lastError: null },
        { merge: true }
      );
    }

    return { transaction: updatedTransaction, subscription: newSubscription, alreadyCaptured: false };
  });

  memoryTransactions.set(orderId, result.transaction);
  memorySubscriptions.set(userId, result.subscription);

  return result;
}

/**
 * Authoritatively verifies a returned payment signature and grants subscription entitlement.
 * ZERO bypass allowed: validates HMAC SHA-256 signature using timing-safe comparison.
 */
export async function verifyPayment(params: {
  userId: string;
  userEmail: string;
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}): Promise<{
  success: boolean;
  status: PaymentStatus;
  subscription: UserSubscriptionState;
  paymentId: string;
  orderId: string;
}> {
  // 1. Strict Runtime Format Validation
  const validation = VerifyPaymentInputSchema.safeParse({
    razorpay_order_id: params.razorpay_order_id,
    razorpay_payment_id: params.razorpay_payment_id,
    razorpay_signature: params.razorpay_signature
  });

  if (!validation.success) {
    const errorDetails = validation.error.issues 
      ? validation.error.issues.map(e => e.message).join(', ') 
      : 'Invalid payment verification payload';
    throw new PaymentVerificationError(
      `Malformed payment payload: ${errorDetails}`,
      400
    );
  }

  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = validation.data;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;

  if (!keySecret) {
    throw new PaymentVerificationError('Server Razorpay Key Secret is not configured.', 500);
  }

  // 2. Cryptographic HMAC SHA-256 Signature Verification
  const isSignatureValid = verifyRazorpayPaymentSignature({
    orderId: razorpay_order_id,
    paymentId: razorpay_payment_id,
    signature: razorpay_signature,
    keySecret
  });

  if (!isSignatureValid) {
    console.error(`Invalid payment signature attempt for order ${razorpay_order_id}.`);
    throw new PaymentVerificationError('Payment verification failed: Invalid cryptographic signature.', 400);
  }

  // 3. Retrieve and Strictly Validate Existing Order / Transaction from Durable Firestore Ledger
  const db = firebaseAdmin?.adminDb;
  if (!db) {
    throw new PaymentVerificationError(
      'Payment ledger database is temporarily unavailable. Please try again shortly.',
      503
    );
  }

  let transaction: ServerTransaction | undefined;
  try {
    const doc = await db.collection('transactions').doc(razorpay_order_id).get();
    if (doc.exists) {
      transaction = doc.data() as ServerTransaction;
    }
  } catch (e) {
    console.error('Error reading transaction from Firestore:', e);
    throw new PaymentVerificationError(
      'Unable to read payment order from database. Please retry shortly.',
      503
    );
  }

  let planTier: 'pro' | 'nursery';
  let billingCycle: BillingCycle;
  let alreadyCaptured = false;
  try {
    const validated = validateStoredTransactionForVerification({
      transaction,
      authenticatedUserId: params.userId,
      paymentId: razorpay_payment_id
    });
    planTier = validated.planTier;
    billingCycle = validated.billingCycle;
    alreadyCaptured = validated.alreadyCaptured;
  } catch (err) {
    if (err instanceof PaymentRuleError) {
      throw new PaymentVerificationError(err.message, err.statusCode);
    }
    throw err;
  }

  const verifiedTransaction = transaction!;
  const planConfig = CANONICAL_PLAN_BY_TIER[planTier];

  if (alreadyCaptured) {
    const activeSub = await getAuthoritativeSubscription(params.userId);
    return {
      success: true,
      status: 'captured',
      subscription: activeSub,
      paymentId: razorpay_payment_id,
      orderId: razorpay_order_id
    };
  }

  // Ensure this paymentId has not already been associated with another order or user
  const prePaymentDoc = await db.collection('payments').doc(razorpay_payment_id).get();
  if (prePaymentDoc.exists) {
    const existingPayment = prePaymentDoc.data() as { orderId?: string; userId?: string };
    if (
      (existingPayment.orderId && existingPayment.orderId !== verifiedTransaction.orderId) ||
      (existingPayment.userId && existingPayment.userId !== params.userId)
    ) {
      throw new PaymentVerificationError(
        'Payment ID is already associated with another order or user.',
        409
      );
    }
  }

  // 4. Verify Gateway Status via Razorpay SDK
  const razorpay = getRazorpayClient();
  if (!razorpay) {
    throw new PaymentVerificationError('Payment gateway client is not configured.', 503);
  }

  let paymentMethod: string | undefined;
  try {
    const paymentRecord = await razorpay.payments.fetch(razorpay_payment_id);
    const reconciled = reconcileGatewayPayment({
      transaction: verifiedTransaction,
      paymentRecord
    });
    paymentMethod = reconciled.paymentMethod;
  } catch (err: any) {
    if (err instanceof PaymentRuleError) {
      throw new PaymentVerificationError(err.message, err.statusCode);
    }
    if (err instanceof PaymentVerificationError) throw err;
    console.error(
      JSON.stringify({
        event: 'payment.gateway_fetch_error',
        orderId: razorpay_order_id,
        paymentId: razorpay_payment_id,
        statusCode: err?.statusCode || 502,
        gatewayCode: err?.error?.code || null,
        message: err?.error?.description || err?.message || 'Gateway fetch error'
      })
    );
    throw new PaymentVerificationError(
      'Unable to verify payment status with the gateway right now. Please retry shortly.',
      502
    );
  }

  // 5. Reconcile & Commit Transaction, Payment & Entitlement Atomically via Shared Service
  try {
    const reconciled = await reconcileCapturedPayment({
      db,
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
      userId: params.userId,
      signature: razorpay_signature,
      paymentMethod
    });

    return {
      success: true,
      status: 'captured',
      subscription: reconciled.subscription,
      paymentId: razorpay_payment_id,
      orderId: razorpay_order_id
    };
  } catch (err: any) {
    if (err instanceof PaymentVerificationError) throw err;
    console.error('Failed to persist verified payment to Firestore:', err);
    throw new PaymentVerificationError(
      'Payment was confirmed by the gateway, but saving your subscription failed. Please retry in a moment.',
      503
    );
  }
}

/**
 * Validates Razorpay Webhook Signatures using the raw request body.
 */
export function verifyWebhookSignature(rawBody: string | Buffer, headerSignature?: string): boolean {
  if (!headerSignature) return false;

  const secret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
  if (!secret) return false;

  try {
    const expectedSignature = crypto
      .createHmac('sha256', secret)
      .update(typeof rawBody === 'string' ? Buffer.from(rawBody, 'utf8') : rawBody)
      .digest('hex');

    const expectedBuf = Buffer.from(expectedSignature, 'utf8');
    const actualBuf = Buffer.from(headerSignature.trim(), 'utf8');

    if (expectedBuf.length !== actualBuf.length) return false;
    return crypto.timingSafeEqual(expectedBuf, actualBuf);
  } catch (err) {
    console.error('Error verifying webhook signature:', err);
    return false;
  }
}

/**
 * Idempotently processes a verified Razorpay Webhook event.
 */
const WEBHOOK_PROCESSING_LEASE_MS = 60_000;

export async function processWebhookEvent(
  event: RazorpayWebhookEvent, 
  rawEventId?: string
): Promise<{ handled: boolean; duplicate?: boolean; action?: string }> {
  const eventId = rawEventId?.trim();
  if (!eventId) {
    throw new PaymentVerificationError(
      'Missing webhook event ID (x-razorpay-event-id).',
      400
    );
  }

  const db = firebaseAdmin?.adminDb;
  if (!db) {
    throw new PaymentVerificationError(
      'Payment ledger database is temporarily unavailable for webhook processing.',
      503
    );
  }

  const eventRef = db.collection('razorpayWebhookEvents').doc(eventId);
  const claimNowMs = Date.now();
  const claimNowIso = new Date(claimNowMs).toISOString();

  // Atomically claim the webhook event in Firestore using a durable state machine:
  // 'processing' (active lease) -> 'processed' (terminal) | 'failed' (retryable)
  const claimState = await db.runTransaction(async (tx) => {
    const existingDoc = await tx.get(eventRef);
    if (existingDoc.exists) {
      const data = existingDoc.data() as {
        status?: string;
        receivedAt?: string;
        attempts?: number;
      };
      if (data.status === 'processed' || !data.status) {
        return { alreadyProcessed: true as const };
      }
      if (data.status === 'processing' && data.receivedAt) {
        const claimedMs = new Date(data.receivedAt).getTime();
        if (!Number.isNaN(claimedMs) && claimNowMs - claimedMs < WEBHOOK_PROCESSING_LEASE_MS) {
          throw new PaymentVerificationError(
            'Webhook event is currently being processed by another worker. Retry shortly.',
            503
          );
        }
      }
      // Reclaim if previous attempt failed or its processing lease expired
      tx.set(
        eventRef,
        {
          event: event.event,
          status: 'processing',
          receivedAt: claimNowIso,
          attempts: (data.attempts || 0) + 1
        },
        { merge: true }
      );
      return { alreadyProcessed: false as const };
    }

    tx.set(eventRef, {
      event: event.event,
      status: 'processing',
      receivedAt: claimNowIso,
      processedAt: null,
      attempts: 1,
      lastError: null
    });
    return { alreadyProcessed: false as const };
  });

  if (claimState.alreadyProcessed) {
    return { handled: true, duplicate: true, action: 'skipped_duplicate' };
  }

  try {
    // Handle Event Types
    switch (event.event) {
      case 'order.paid':
      case 'payment.captured': {
        const paymentEntity = event.payload.payment?.entity;
        const orderEntity = event.payload.order?.entity;
        const orderId = paymentEntity?.order_id || orderEntity?.id;
        const paymentId = paymentEntity?.id || (event.event === 'order.paid' ? orderEntity?.id : undefined);
        const notes = paymentEntity?.notes || orderEntity?.notes || {};

        if (!orderId || !paymentId) {
          throw new PaymentVerificationError(
            'Webhook payload is missing required order_id or payment_id.',
            400
          );
        }

        const txRef = db.collection('transactions').doc(orderId);
        const txDoc = await txRef.get();
        if (!txDoc.exists) {
          throw new PaymentVerificationError(
            `Order record ${orderId} not found in ledger; cannot activate subscription from webhook.`,
            404
          );
        }

        const storedTx = txDoc.data() as ServerTransaction;

        // Verify ownership if Razorpay notes include userId
        if (notes.userId && String(notes.userId) !== storedTx.userId) {
          throw new PaymentVerificationError(
            'Webhook order ownership mismatch: notes.userId does not match stored order owner.',
            403
          );
        }

        // Validate stored plan, billing cycle, currency, and canonical pricing
        if (storedTx.planId !== 'pro' && storedTx.planId !== 'nursery') {
          throw new PaymentVerificationError('Invalid plan tier on stored order record.', 400);
        }
        if (storedTx.billingCycle !== 'monthly' && storedTx.billingCycle !== 'yearly') {
          throw new PaymentVerificationError('Invalid billing cycle on stored order record.', 400);
        }
        if ((storedTx.currency || '').toUpperCase() !== 'INR') {
          throw new PaymentVerificationError(`Invalid stored order currency: ${storedTx.currency}`, 400);
        }

        const planTier = storedTx.planId;
        const billingCycle = storedTx.billingCycle;
        const planConfig = CANONICAL_PLAN_BY_TIER[planTier];
        const expectedAmountPaise = planConfig.pricing[billingCycle].amountPaiseINR;

        if (storedTx.amountPaise !== expectedAmountPaise) {
          throw new PaymentVerificationError('Stored order amount integrity check failed.', 400);
        }

        // Require and compare captured amount & currency from gateway payload against stored order
        const gatewayAmount =
          paymentEntity?.amount !== undefined
            ? Number(paymentEntity.amount)
            : orderEntity?.amount_paid !== undefined
              ? Number(orderEntity.amount_paid)
              : orderEntity?.amount !== undefined
                ? Number(orderEntity.amount)
                : NaN;

        if (Number.isNaN(gatewayAmount) || gatewayAmount !== storedTx.amountPaise) {
          throw new PaymentVerificationError(
            `Webhook amount mismatch: expected ${storedTx.amountPaise} paise, got ${gatewayAmount}.`,
            400
          );
        }

        const gatewayCurrency = paymentEntity?.currency || orderEntity?.currency;
        if (!gatewayCurrency || gatewayCurrency.toUpperCase() !== storedTx.currency.toUpperCase()) {
          throw new PaymentVerificationError(
            `Webhook currency mismatch: expected ${storedTx.currency}, got ${gatewayCurrency}.`,
            400
          );
        }

        const rawMethod = paymentEntity?.method || storedTx.method;
        const paymentMethod = rawMethod ? String(rawMethod).toUpperCase() : undefined;

        await reconcileCapturedPayment({
          db,
          orderId,
          paymentId,
          userId: storedTx.userId,
          paymentMethod,
          webhookConfirmed: true,
          webhookEventRef: eventRef
        });

        return { handled: true, action: 'entitlement_activated' };
      }

      case 'payment.failed': {
        const paymentEntity = event.payload.payment?.entity;
        const orderId = paymentEntity?.order_id;
        const failureReason = paymentEntity?.error_description || 'Payment rejected by gateway.';

        const batch = db.batch();
        let failedTxUpdate: ServerTransaction | undefined;
        if (orderId) {
          const txRef = db.collection('transactions').doc(orderId);
          const txDoc = await txRef.get();
          if (txDoc.exists) {
            const existing = txDoc.data() as ServerTransaction;
            if (existing.status !== 'captured') {
              batch.set(txRef, { status: 'failed', failureReason }, { merge: true });
              failedTxUpdate = { ...existing, status: 'failed', failureReason };
            }
          }
        }
        batch.set(
          eventRef,
          {
            eventId,
            event: event.event,
            status: 'processed',
            orderId: orderId || null,
            processedAt: new Date().toISOString()
          },
          { merge: true }
        );
        await batch.commit();

        if (orderId && failedTxUpdate) {
          memoryTransactions.set(orderId, failedTxUpdate);
        }
        return { handled: true, action: 'payment_failed_recorded' };
      }

      case 'refund.processed': {
        const refundEntity = event.payload.refund?.entity;
        const refundId = refundEntity?.id;
        const paymentId = refundEntity?.payment_id;
        const refundAmountPaise = Number(refundEntity?.amount || 0);
        const refundCurrency = (refundEntity?.currency || '').toUpperCase();

        if (!refundId || !paymentId || !Number.isFinite(refundAmountPaise) || refundAmountPaise <= 0) {
          throw new PaymentVerificationError(
            'Refund webhook payload is missing required refund_id, payment_id, or positive amount.',
            400
          );
        }

        const nowIso = new Date().toISOString();
        const batch = db.batch();
        const revokedUsers: string[] = [];
        const updatedTxCache: Array<{ orderId: string; tx: ServerTransaction }> = [];

        // Query durable Firestore transaction ledger by paymentId (survives restarts)
        const txSnap = await db
          .collection('transactions')
          .where('paymentId', '==', paymentId)
          .get();

        let isAnyFullRefund = false;
        let matchedOrderId: string | null = null;

        for (const txDoc of txSnap.docs) {
          const tx = txDoc.data() as ServerTransaction;
          matchedOrderId = tx.orderId || txDoc.id;

          if (refundCurrency && refundCurrency !== (tx.currency || 'INR').toUpperCase()) {
            throw new PaymentVerificationError(
              `Refund currency mismatch: expected ${tx.currency}, got ${refundCurrency}.`,
              400
            );
          }

          const existingRefundIds = Array.isArray(tx.refundIds) ? tx.refundIds : [];
          if (existingRefundIds.includes(refundId)) {
            continue;
          }

          const previousRefundedPaise = Number(tx.refundedAmountPaise || 0);
          const newTotalRefundedPaise = Math.min(tx.amountPaise, previousRefundedPaise + refundAmountPaise);
          const isFullRefund = newTotalRefundedPaise >= tx.amountPaise;
          if (isFullRefund) {
            isAnyFullRefund = true;
          }

          const nextStatus: PaymentStatus = isFullRefund ? 'refunded' : 'partially_refunded';
          const nextHistory = [
            ...(Array.isArray(tx.refundHistory) ? tx.refundHistory : []),
            {
              refundId,
              amountPaise: refundAmountPaise,
              currency: refundCurrency || tx.currency,
              processedAt: nowIso
            }
          ];
          const nextRefundIds = [...existingRefundIds, refundId];

          const updatedTx: ServerTransaction = {
            ...tx,
            status: nextStatus,
            refundId,
            refundIds: nextRefundIds,
            refundedAmountPaise: newTotalRefundedPaise,
            refundedAt: nowIso,
            refundHistory: nextHistory
          };

          batch.set(
            txDoc.ref,
            {
              status: nextStatus,
              refundId,
              refundIds: nextRefundIds,
              refundedAmountPaise: newTotalRefundedPaise,
              refundedAt: nowIso,
              refundHistory: nextHistory
            },
            { merge: true }
          );
          updatedTxCache.push({ orderId: tx.orderId, tx: updatedTx });

          // Only revoke subscription entitlement on a FULL refund, and only if the active
          // subscription's paymentId matches this refunded payment.
          if (isFullRefund) {
            const subRef = db.collection('subscriptions').doc(tx.userId);
            const subDoc = await subRef.get();
            if (subDoc.exists) {
              const subData = subDoc.data() as UserSubscriptionState;
              if (subData.paymentId === paymentId) {
                const revoked = {
                  status: 'canceled' as const,
                  isPro: false,
                  refundedAt: nowIso,
                  refundId
                };
                batch.set(subRef, revoked, { merge: true });
                batch.set(
                  db.collection('users').doc(tx.userId),
                  { isPro: false, subscription: { ...subData, ...revoked } },
                  { merge: true }
                );
                revokedUsers.push(tx.userId);
              }
            }
          }
        }

        // Record durable refund audit document keyed by refundId
        batch.set(
          db.collection('refunds').doc(refundId),
          {
            paymentId,
            orderId: matchedOrderId,
            amountPaise: refundAmountPaise,
            status: 'processed',
            processedAt: nowIso
          },
          { merge: true }
        );

        batch.set(
          eventRef,
          {
            status: 'processed',
            processedAt: nowIso,
            lastError: null
          },
          { merge: true }
        );
        await batch.commit();

        // Update in-memory read-through caches ONLY after durable Firestore commit succeeds
        for (const item of updatedTxCache) {
          memoryTransactions.set(item.orderId, item.tx);
        }
        for (const userId of revokedUsers) {
          const cached = memorySubscriptions.get(userId);
          if (cached) {
            memorySubscriptions.set(userId, { ...cached, status: 'canceled', isPro: false });
          }
        }
        return {
          handled: true,
          action: isAnyFullRefund ? 'refund_processed' : 'partial_refund_recorded'
        };
      }

      case 'refund.created': {
        const refundEntity = event.payload.refund?.entity;
        const refundId = refundEntity?.id;
        const paymentId = refundEntity?.payment_id;
        const refundAmountPaise = Number(refundEntity?.amount || 0);
        const refundCurrency = (refundEntity?.currency || 'INR').toUpperCase();

        if (!refundId || !paymentId || !Number.isFinite(refundAmountPaise) || refundAmountPaise <= 0) {
          throw new PaymentVerificationError(
            'Refund created webhook is missing required refund_id, payment_id, or positive amount.',
            400
          );
        }

        const nowIso = new Date().toISOString();
        const batch = db.batch();
        batch.set(
          db.collection('refunds').doc(refundId),
          {
            refundId,
            paymentId,
            amountPaise: refundAmountPaise,
            currency: refundCurrency,
            status: 'created',
            createdAt: nowIso
          },
          { merge: true }
        );
        batch.set(
          eventRef,
          {
            eventId,
            event: event.event,
            status: 'processed',
            refundId,
            paymentId,
            processedAt: nowIso
          },
          { merge: true }
        );
        await batch.commit();

        return { handled: true, action: 'refund_created_recorded' };
      }

      case 'refund.failed': {
        const refundEntity = event.payload.refund?.entity;
        const refundId = refundEntity?.id;
        const paymentId = refundEntity?.payment_id;

        if (!refundId || !paymentId) {
          throw new PaymentVerificationError(
            'Refund failed webhook is missing required refund_id or payment_id.',
            400
          );
        }

        const nowIso = new Date().toISOString();
        const batch = db.batch();
        batch.set(
          db.collection('refunds').doc(refundId),
          {
            refundId,
            paymentId,
            status: 'failed',
            failedAt: nowIso
          },
          { merge: true }
        );
        batch.set(
          eventRef,
          {
            eventId,
            event: event.event,
            status: 'processed',
            refundId,
            paymentId,
            processedAt: nowIso
          },
          { merge: true }
        );
        await batch.commit();

        return { handled: true, action: 'refund_failed_recorded' };
      }
    }

    await eventRef.set(
      {
        eventId,
        event: event.event,
        status: 'processed',
        processedAt: new Date().toISOString()
      },
      { merge: true }
    );
    return { handled: true, action: 'event_acknowledged' };
  } catch (err: any) {
    // Mark failed so Razorpay retries can reclaim and re-process the event cleanly
    await eventRef
      .set(
        {
          status: 'failed',
          lastError: err?.message || 'Unknown webhook error'
        },
        { merge: true }
      )
      .catch(() => {});
    throw err;
  }
}

/**
 * Retrieves the authoritative subscription entitlement for a user.
 * Reads from Firestore first when available so serverless instances never serve stale memory.
 */
export async function getAuthoritativeSubscription(userId: string): Promise<UserSubscriptionState> {
  let sub: UserSubscriptionState | undefined;

  if (firebaseAdmin?.adminDb) {
    try {
      const doc = await firebaseAdmin.adminDb.collection('subscriptions').doc(userId).get();
      if (doc.exists) {
        sub = doc.data() as UserSubscriptionState;
        memorySubscriptions.set(userId, sub);
      } else {
        // Authoritative store has no subscription: evict any stale in-memory entry
        memorySubscriptions.delete(userId);
        return {
          status: 'none',
          planId: 'free',
          planName: 'Folicue Free',
          isPro: false,
        };
      }
    } catch (e) {
      console.warn('Error reading user subscription from Firestore:', e);
      // Fail closed to free rather than serving potentially stale/revoked in-memory entitlement
      return {
        status: 'none',
        planId: 'free',
        planName: 'Folicue Free',
        isPro: false,
      };
    }
  } else {
    sub = memorySubscriptions.get(userId);
  }

  if (!sub) {
    return {
      status: 'none',
      planId: 'free',
      planName: 'Folicue Free',
      isPro: false
    };
  }

  if (sub.status === 'canceled' || sub.status === 'expired' || sub.status === 'none') {
    sub.isPro = false;
    return sub;
  }

  // Check expiration
  if (sub.expiresAt) {
    const expiryTime = new Date(sub.expiresAt).getTime();
    if (isNaN(expiryTime) || expiryTime < Date.now()) {
      sub.status = 'expired';
      sub.isPro = false;
    } else {
      sub.isPro = true;
    }
  }

  return sub;
}

/**
 * Retrieves authoritative transaction history for a user from database.
 */
export async function getUserTransactions(userId: string): Promise<ServerTransaction[]> {
  if (firebaseAdmin?.adminDb) {
    try {
      const snap = await firebaseAdmin.adminDb
        .collection('transactions')
        .where('userId', '==', userId)
        .orderBy('createdAt', 'desc')
        .get();

      return snap.docs.map(d => d.data() as ServerTransaction);
    } catch (e) {
      console.warn('Error fetching transactions from Firestore:', e);
      return [];
    }
  }

  const list: ServerTransaction[] = [];
  for (const tx of memoryTransactions.values()) {
    if (tx.userId === userId) {
      list.push(tx);
    }
  }
  return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}
