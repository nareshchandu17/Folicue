import { describe, it, expect } from 'vitest';
import crypto from 'crypto';
import {
  CreateOrderInputSchema,
  VerifyPaymentInputSchema
} from '../src/services/paymentSchemas';
import {
  PaymentRuleError,
  verifyRazorpayPaymentSignature,
  validateStoredTransactionForVerification,
  reconcileGatewayPayment
} from '../src/server/paymentRules';
import type { ServerTransaction } from '../src/types/payment';

describe('Level 1 — Pure Payment Rules Unit Tests (no Razorpay or Firebase)', () => {
  const KEY_SECRET = 'level1_test_razorpay_secret_32chars!';
  const BASE_TX: ServerTransaction = {
    id: 'tx_order_level1_001',
    userId: 'user_level1_001',
    userEmail: 'level1@folicue.ai',
    orderId: 'order_level1_001',
    razorpayOrderId: 'order_level1_001',
    planId: 'pro',
    planName: 'Folicue Grower Plan',
    billingCycle: 'yearly',
    amount: 1908,
    amountPaise: 190800,
    currency: 'INR',
    status: 'created',
    createdAt: '2026-12-19T00:00:00.000Z'
  };

  it('1. Valid signature -> Accepted', () => {
    const paymentId = 'pay_level1_valid_001';
    const signature = crypto
      .createHmac('sha256', KEY_SECRET)
      .update(`${BASE_TX.orderId}|${paymentId}`)
      .digest('hex');

    const ok = verifyRazorpayPaymentSignature({
      orderId: BASE_TX.orderId,
      paymentId,
      signature,
      keySecret: KEY_SECRET
    });

    expect(ok).toBe(true);
  });

  it('2. Invalid signature -> Rejected', () => {
    const paymentId = 'pay_level1_invalid_001';
    const validSig = crypto
      .createHmac('sha256', KEY_SECRET)
      .update(`${BASE_TX.orderId}|${paymentId}`)
      .digest('hex');
    const tamperedSig = `${validSig.slice(0, -1)}${validSig.endsWith('a') ? 'b' : 'a'}`;

    const ok = verifyRazorpayPaymentSignature({
      orderId: BASE_TX.orderId,
      paymentId,
      signature: tamperedSig,
      keySecret: KEY_SECRET
    });

    expect(ok).toBe(false);
  });

  it('3. Wrong signature length -> Rejected', () => {
    const ok = verifyRazorpayPaymentSignature({
      orderId: BASE_TX.orderId,
      paymentId: 'pay_level1_short_001',
      signature: 'short_sig_len',
      keySecret: KEY_SECRET
    });

    expect(ok).toBe(false);
  });

  it('4. Invalid order ID format -> Rejected', () => {
    const parsed = VerifyPaymentInputSchema.safeParse({
      razorpay_order_id: 'invalid_order_prefix_123',
      razorpay_payment_id: 'pay_level1_valid_001',
      razorpay_signature: 'a'.repeat(64)
    });

    expect(parsed.success).toBe(false);
  });

  it('5. Unsupported plan -> Rejected', () => {
    const parsed = CreateOrderInputSchema.safeParse({
      planId: 'enterprise_unlimited',
      billingCycle: 'monthly'
    });

    expect(parsed.success).toBe(false);
  });

  it('6. Invalid billing cycle -> Rejected', () => {
    const parsed = CreateOrderInputSchema.safeParse({
      planId: 'pro',
      billingCycle: 'weekly'
    });

    expect(parsed.success).toBe(false);
  });

  it('7. Amount mismatch -> Rejected', () => {
    expect(() =>
      reconcileGatewayPayment({
        transaction: BASE_TX,
        paymentRecord: {
          order_id: BASE_TX.orderId,
          status: 'captured',
          amount: 19900, // mismatched: 19900 vs 190800
          currency: 'INR',
          method: 'upi'
        }
      })
    ).toThrow(PaymentRuleError);

    try {
      reconcileGatewayPayment({
        transaction: BASE_TX,
        paymentRecord: {
          order_id: BASE_TX.orderId,
          status: 'captured',
          amount: 19900,
          currency: 'INR'
        }
      });
    } catch (err: any) {
      expect(err.statusCode).toBe(400);
      expect(err.message).toMatch(/amount mismatch/i);
    }
  });

  it('8. Authorized but not captured -> No entitlement', () => {
    let caught: any;
    try {
      reconcileGatewayPayment({
        transaction: BASE_TX,
        paymentRecord: {
          order_id: BASE_TX.orderId,
          status: 'authorized',
          amount: BASE_TX.amountPaise,
          currency: 'INR',
          method: 'card'
        }
      });
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(PaymentRuleError);
    expect(caught.statusCode).toBe(409);
    expect(caught.message).toMatch(/not yet captured/i);
  });

  it('9. Unknown transaction -> Rejected', () => {
    let caught: any;
    try {
      validateStoredTransactionForVerification({
        transaction: null,
        authenticatedUserId: BASE_TX.userId,
        paymentId: 'pay_level1_unknown_001'
      });
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(PaymentRuleError);
    expect(caught.statusCode).toBe(404);
    expect(caught.message).toMatch(/not found/i);
  });
});
