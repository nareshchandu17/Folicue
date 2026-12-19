/**
 * E2E Test Server Harness
 * Runs the real Express + Vite app against Firebase Auth & Firestore Emulators
 * with a deterministic Razorpay Test Mode gateway mock.
 */
import 'dotenv/config';
import http from 'http';
import crypto from 'crypto';

const E2E_KEY_ID = process.env.RAZORPAY_KEY_ID || 'rzp_test_e2e_folicue_123';
const E2E_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'e2e_razorpay_secret_key_32chars!!';
const E2E_WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || 'e2e_webhook_secret_key_32chars!';

// Align Admin SDK projectId with Vite's VITE_FIREBASE_PROJECT_ID so Auth Emulator tokens verify cleanly
const clientProjectId = process.env.VITE_FIREBASE_PROJECT_ID || process.env.FIREBASE_PROJECT_ID || 'demo-no-project';
process.env.FIREBASE_PROJECT_ID = clientProjectId;
process.env.GCLOUD_PROJECT = clientProjectId;
process.env.RAZORPAY_KEY_ID = E2E_KEY_ID;
process.env.VITE_RAZORPAY_KEY_ID = E2E_KEY_ID;
process.env.RAZORPAY_KEY_SECRET = E2E_KEY_SECRET;
process.env.RAZORPAY_WEBHOOK_SECRET = E2E_WEBHOOK_SECRET;
process.env.E2E_TEST_MODE = 'true';

const createdOrders = new Map<string, { id: string; amount: number; currency: string }>();

(globalThis as any).__E2E_RAZORPAY_MOCK__ = {
  orders: {
    create: async (params: any) => {
      const id = `order_e2e_${crypto.randomBytes(6).toString('hex')}`;
      const record = {
        id,
        amount: Number(params.amount),
        currency: params.currency || 'INR',
        receipt: params.receipt,
        notes: params.notes,
        status: 'created'
      };
      createdOrders.set(id, record);
      return record;
    }
  },
  payments: {
    fetch: async (paymentId: string) => {
      // Allow tests to encode orderId in paymentId or use the latest created order
      const match = Array.from(createdOrders.values()).find((o) =>
        paymentId.includes(o.id.replace('order_', ''))
      );
      const latest = match || Array.from(createdOrders.values()).pop();
      return {
        id: paymentId,
        order_id: latest?.id || 'order_missing',
        amount: latest?.amount || 19900,
        currency: latest?.currency || 'INR',
        status: 'captured',
        method: 'upi'
      };
    }
  }
};

async function main() {
  await import('../../src/services/firebase-admin');
  await import('../../server');
}

main().catch((err) => {
  console.error('[e2eServer] Fatal error:', err);
  process.exit(1);
});
