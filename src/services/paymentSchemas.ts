/**
 * Runtime Payment Validation Schemas via Zod
 * Enforces zero-trust input validation on browser payloads, webhooks, and gateway responses.
 */

import { z } from 'zod';
import { CanonicalPlanConfig } from '../types/payment';

// Immutable Canonical Pricing Configuration (Single Source of Truth)
export const CANONICAL_PLANS: CanonicalPlanConfig = {
  id: 'pro',
  name: 'Folicue Grower Plan',
  tagline: '30 monthly leaf & disease scans, full recovery timelines, and local weather alerts',
  description: 'Detailed disease checks, 30 monthly scans, and saved plant history across devices',
  features: [
    '30 Leaf & Disease Scans / Month',
    'Detailed Disease Checks & Recovery Plans',
    'Watering & Leaf Health Stats',
    'Unlimited Leaf Photo Timeline',
    'Saved Plant History Across Devices',
    '24/7 Sage Plant Helper Chat',
    '1-Click Google Calendar Care Sync'
  ],
  pricing: {
    monthly: {
      amountINR: 199,
      amountPaiseINR: 19900,
      amountUSD: 2.99,
      periodDays: 30
    },
    yearly: {
      amountINR: 1908,
      amountPaiseINR: 190800,
      amountUSD: 22.99,
      periodDays: 365
    }
  }
};

export const CANONICAL_NURSERY_PLAN: CanonicalPlanConfig = {
  id: 'nursery',
  name: 'Folicue Nursery Plan',
  tagline: 'Built for nurseries, garden centers, and commercial plant caretakers',
  description: 'Up to 5 staff seats, 30 monthly scans, zone health tracking, QR care cards, and GST invoices',
  features: [
    '30 Leaf & Disease Scans / Month',
    'Up to 5 Staff Seats with Shared Greenhouse',
    'Zone & Inventory Health Batch Tracking',
    'Printable QR Care Sheets for Customer Pots',
    'GST-Compliant Tax Invoices & Priority Support'
  ],
  pricing: {
    monthly: {
      amountINR: 1299,
      amountPaiseINR: 129900,
      amountUSD: 15.99,
      periodDays: 30
    },
    yearly: {
      amountINR: 11688,
      amountPaiseINR: 1168800,
      amountUSD: 139.99,
      periodDays: 365
    }
  }
};

export const CANONICAL_PLAN_BY_TIER: Record<'pro' | 'nursery', CanonicalPlanConfig> = {
  pro: CANONICAL_PLANS,
  nursery: CANONICAL_NURSERY_PLAN,
};

// Schema for client order creation requests
export const CreateOrderInputSchema = z.object({
  planId: z.enum(['pro', 'nursery']),
  billingCycle: z.enum(['monthly', 'yearly'])
}).strict();

export type CreateOrderInput = z.infer<typeof CreateOrderInputSchema>;

// Strict schema for payment verification requests from Razorpay Checkout callback
export const VerifyPaymentInputSchema = z.object({
  razorpay_order_id: z.string()
    .trim()
    .min(10, 'Razorpay order ID is too short')
    .max(64, 'Razorpay order ID is too long')
    .regex(/^order_[a-zA-Z0-9_-]+$/, 'Invalid Razorpay order ID format'),
  razorpay_payment_id: z.string()
    .trim()
    .min(10, 'Razorpay payment ID is too short')
    .max(64, 'Razorpay payment ID is too long')
    .regex(/^pay_[a-zA-Z0-9_-]+$/, 'Invalid Razorpay payment ID format'),
  razorpay_signature: z.string()
    .trim()
    .length(64, 'Razorpay signature must be a 64-character SHA-256 HMAC hex string')
    .regex(/^[a-fA-F0-9]{64}$/, 'Razorpay signature must be valid hexadecimal')
}).strict();

export type VerifyPaymentInput = z.infer<typeof VerifyPaymentInputSchema>;

// Schema for Razorpay Webhook Events
export const RazorpayWebhookEventSchema = z.object({
  entity: z.literal('event'),
  account_id: z.string().optional(),
  event: z.enum([
    'payment.authorized',
    'payment.captured',
    'payment.failed',
    'order.paid',
    'refund.created',
    'refund.processed',
    'refund.failed'
  ]),
  contains: z.array(z.string()).optional(),
  payload: z.object({
    payment: z.object({
      entity: z.object({
        id: z.string(),
        amount: z.number().int().positive(),
        currency: z.string(),
        status: z.string(),
        order_id: z.string().nullable().optional(),
        method: z.string().optional(),
        email: z.string().optional(),
        contact: z.string().optional(),
        error_code: z.string().nullable().optional(),
        error_description: z.string().nullable().optional(),
        notes: z.record(z.string(), z.any()).optional()
      })
    }).optional(),
    order: z.object({
      entity: z.object({
        id: z.string(),
        amount: z.number().int().positive(),
        amount_paid: z.number().int().optional(),
        amount_due: z.number().int().optional(),
        currency: z.string(),
        status: z.string(),
        receipt: z.string().optional(),
        notes: z.record(z.string(), z.any()).optional()
      })
    }).optional(),
    refund: z.object({
      entity: z.object({
        id: z.string(),
        payment_id: z.string(),
        amount: z.number().int().positive(),
        currency: z.string(),
        status: z.string()
      })
    }).optional()
  }),
  created_at: z.number()
});

export type RazorpayWebhookEvent = z.infer<typeof RazorpayWebhookEventSchema>;
