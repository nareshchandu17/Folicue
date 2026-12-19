/**
 * Pure Payment Verification & Reconciliation Rules
 * Zero external I/O (no Razorpay SDK or Firebase dependencies).
 */

import crypto from 'crypto';
import { CANONICAL_PLAN_BY_TIER } from '../services/paymentSchemas';
import type { BillingCycle, ServerTransaction } from '../types/payment';

export class PaymentRuleError extends Error {
  constructor(message: string, public statusCode: number = 400) {
    super(message);
    this.name = 'PaymentRuleError';
  }
}

/**
 * Verifies a Razorpay Checkout HMAC SHA-256 signature using timing-safe comparison.
 */
export function verifyRazorpayPaymentSignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
  keySecret: string;
}): boolean {
  const expectedSignature = crypto
    .createHmac('sha256', params.keySecret)
    .update(`${params.orderId}|${params.paymentId}`)
    .digest('hex');

  const expectedBuf = Buffer.from(expectedSignature, 'utf8');
  const actualBuf = Buffer.from(params.signature, 'utf8');

  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

/**
 * Validates that a stored transaction exists, belongs to the authenticated user,
 * has valid canonical plan/cycle/currency/amount, and is in a verifiable state.
 */
export function validateStoredTransactionForVerification(params: {
  transaction: ServerTransaction | null | undefined;
  authenticatedUserId: string;
  paymentId: string;
}): {
  planTier: 'pro' | 'nursery';
  billingCycle: BillingCycle;
  alreadyCaptured: boolean;
} {
  const { transaction, authenticatedUserId, paymentId } = params;

  if (!transaction) {
    throw new PaymentRuleError(
      'Order record not found. Payment cannot be verified without an initialized order.',
      404
    );
  }

  if (transaction.userId !== authenticatedUserId) {
    throw new PaymentRuleError(
      'Order ownership mismatch: this order belongs to a different account.',
      403
    );
  }

  if (transaction.planId !== 'pro' && transaction.planId !== 'nursery') {
    throw new PaymentRuleError('Invalid plan tier on stored order record.', 400);
  }

  if (transaction.billingCycle !== 'monthly' && transaction.billingCycle !== 'yearly') {
    throw new PaymentRuleError('Invalid billing cycle on stored order record.', 400);
  }

  if ((transaction.currency || '').toUpperCase() !== 'INR') {
    throw new PaymentRuleError(`Invalid order currency: ${transaction.currency}`, 400);
  }

  const planConfig = CANONICAL_PLAN_BY_TIER[transaction.planId];
  const expectedAmountPaise = planConfig.pricing[transaction.billingCycle].amountPaiseINR;
  if (transaction.amountPaise !== expectedAmountPaise) {
    throw new PaymentRuleError('Stored order amount integrity check failed.', 400);
  }

  if (transaction.status === 'captured') {
    if (transaction.paymentId === paymentId) {
      return {
        planTier: transaction.planId,
        billingCycle: transaction.billingCycle,
        alreadyCaptured: true
      };
    }
    throw new PaymentRuleError(
      'Order has already been captured with a different payment ID.',
      409
    );
  }

  if (transaction.status !== 'created' && transaction.status !== 'pending') {
    throw new PaymentRuleError(
      `Order is not eligible for verification in its current state: ${transaction.status}`,
      409
    );
  }

  return {
    planTier: transaction.planId,
    billingCycle: transaction.billingCycle,
    alreadyCaptured: false
  };
}

/**
 * Reconciles a gateway payment record against the authoritative stored transaction.
 * Rejects uncaptured ('authorized') payments so no entitlement is granted before capture.
 */
export function reconcileGatewayPayment(params: {
  transaction: ServerTransaction;
  paymentRecord: {
    order_id?: string | null;
    status?: string;
    amount?: number | string;
    currency?: string;
    method?: string;
  } | null | undefined;
}): { paymentMethod?: string } {
  const { transaction, paymentRecord } = params;

  if (!paymentRecord) {
    throw new PaymentRuleError('Payment record not found on Razorpay gateway.', 404);
  }

  if (!paymentRecord.order_id || paymentRecord.order_id !== transaction.orderId) {
    throw new PaymentRuleError('Payment does not belong to the requested order ID.', 400);
  }

  if (paymentRecord.status === 'authorized') {
    throw new PaymentRuleError(
      'Payment is authorized but not yet captured. Please wait for capture confirmation.',
      409
    );
  }

  if (paymentRecord.status !== 'captured') {
    throw new PaymentRuleError(
      `Payment is not in captured state. Status: ${paymentRecord.status}`,
      400
    );
  }

  if (Number(paymentRecord.amount) !== transaction.amountPaise) {
    throw new PaymentRuleError(
      `Amount mismatch: expected ${transaction.amountPaise} paise, gateway recorded ${paymentRecord.amount} paise.`,
      400
    );
  }

  if ((paymentRecord.currency || '').toUpperCase() !== transaction.currency.toUpperCase()) {
    throw new PaymentRuleError(
      `Currency mismatch: expected ${transaction.currency}, gateway recorded ${paymentRecord.currency}.`,
      400
    );
  }

  return {
    paymentMethod: paymentRecord.method ? String(paymentRecord.method).toUpperCase() : undefined
  };
}
