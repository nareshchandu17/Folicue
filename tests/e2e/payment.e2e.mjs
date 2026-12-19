/**
 * Level 3 — Real Browser E2E Payment Tests
 * Uses Playwright (Chromium), Firebase Auth + Firestore Emulators, real Express + Vite server,
 * and deterministic Razorpay Test Mode Checkout & Webhook flows.
 */
import 'dotenv/config';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const clientProjectId = process.env.VITE_FIREBASE_PROJECT_ID || process.env.FIREBASE_PROJECT_ID || 'demo-no-project';
process.env.FIREBASE_PROJECT_ID = clientProjectId;
process.env.GCLOUD_PROJECT = clientProjectId;

const BASE_URL = 'http://127.0.0.1:3098';
const KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'e2e_razorpay_secret_key_32chars!!';
const WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || 'e2e_webhook_secret_key_32chars!';
const AUTH_EMULATOR_URL = `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099'}`;

function signPayment(orderId, paymentId) {
  return crypto
    .createHmac('sha256', KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
}

function signWebhook(rawBody) {
  return crypto
    .createHmac('sha256', WEBHOOK_SECRET)
    .update(Buffer.from(rawBody, 'utf8'))
    .digest('hex');
}

async function createEmulatorUser(email, password) {
  const { firebaseAdmin } = await import('../../src/services/firebase-admin');
  const userRecord = await firebaseAdmin.adminAuth.createUser({
    email,
    password,
    emailVerified: true,
    displayName: 'E2E Test User',
  });

  // Sign in via Auth Emulator REST API to get a valid ID token for API assertions
  const signInRes = await fetch(
    `${AUTH_EMULATOR_URL}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        password,
        returnSecureToken: true,
      }),
    }
  );
  const signInData = await signInRes.json();
  if (!signInRes.ok) throw new Error(`Failed to sign in emulator user: ${JSON.stringify(signInData)}`);
  return { uid: userRecord.uid, email, password, idToken: signInData.idToken };
}

async function waitForServer(url, timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${url}/api/health`);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Server at ${url} did not become ready within ${timeoutMs}ms`);
}

async function sendWebhook(eventPayload, eventId) {
  const rawBody = JSON.stringify(eventPayload);
  const sig = signWebhook(rawBody);
  const res = await fetch(`${BASE_URL}/api/razorpay/webhook`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-razorpay-signature': sig,
      'x-razorpay-event-id': eventId,
    },
    body: rawBody,
  });
  return { status: res.status, body: await res.json() };
}

async function installRazorpayCheckoutMock(page, modeRef) {
  await page.route('https://checkout.razorpay.com/v1/checkout.js', async (route) => {
    const script = `
      window.Razorpay = function(options) {
        const listeners = {};
        return {
          on: function(ev, cb) { listeners[ev] = cb; },
          open: function() {
            const mode = window.__E2E_CHECKOUT_MODE__ || 'success';
            if (mode === 'dismiss') {
              setTimeout(() => options.modal && options.modal.ondismiss && options.modal.ondismiss(), 50);
              return;
            }
            if (mode === 'fail') {
              setTimeout(() => {
                if (listeners['payment.failed']) {
                  listeners['payment.failed']({ error: { description: 'Test card declined by issuer.' } });
                }
              }, 50);
              return;
            }
            if (mode === 'close_before_verify') {
              window.__E2E_LAST_ORDER_ID__ = options.order_id;
              return;
            }
            const suffix = options.order_id.replace('order_', '');
            const paymentId = 'pay_test_' + suffix;
            setTimeout(async () => {
              const sig = await window.__E2E_SIGN_FN__(options.order_id, paymentId);
              options.handler({
                razorpay_order_id: options.order_id,
                razorpay_payment_id: paymentId,
                razorpay_signature: sig
              });
            }, 50);
          }
        };
      };
    `;
    await route.fulfill({
      status: 200,
      contentType: 'application/javascript',
      body: script,
    });
  });

  await page.exposeFunction('__E2E_SIGN_FN__', (orderId, paymentId) => signPayment(orderId, paymentId));
  await page.addInitScript((initialMode) => {
    window.__E2E_CHECKOUT_MODE__ = initialMode;
  }, modeRef.mode);
}

async function signInInBrowser(page, email, password) {
  await page.goto(`${BASE_URL}/pricing`, { waitUntil: 'domcontentloaded' });
  const upgradeBtn = page.getByRole('button', { name: /Upgrade to Grower/i }).first();
  await upgradeBtn.waitFor({ state: 'visible', timeout: 20000 });
  await upgradeBtn.click();

  // Wait for checkout drawer or auth modal
  const emailInput = page.locator('input[type="email"]');
  if (await emailInput.isVisible({ timeout: 4000 }).catch(() => false)) {
    await emailInput.fill(email);
    await page.locator('input[type="password"]').fill(password);
    await page.getByRole('button', { name: /^Sign In$/i }).click();
    await emailInput.waitFor({ state: 'hidden', timeout: 15000 });
  }
}

async function run() {
  assert(process.env.FIRESTORE_EMULATOR_HOST, 'FIRESTORE_EMULATOR_HOST must be set');
  assert(process.env.FIREBASE_AUTH_EMULATOR_HOST, 'FIREBASE_AUTH_EMULATOR_HOST must be set');

  const serverProc = spawn('npx', ['tsx', 'tests/e2e/e2eServer.ts'], {
    env: {
      ...process.env,
      NODE_ENV: 'development',
      PORT: '3098',
      DISABLE_HMR: 'true',
      VITE_USE_FIREBASE_EMULATORS: 'true',
      VITE_FIREBASE_AUTH_EMULATOR_HOST: `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`,
      VITE_FIRESTORE_EMULATOR_HOST: process.env.FIRESTORE_EMULATOR_HOST.split(':')[0],
      VITE_FIRESTORE_EMULATOR_PORT: process.env.FIRESTORE_EMULATOR_HOST.split(':')[1] || '8080',
      E2E_TEST_MODE: 'true',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: true,
  });

  serverProc.stdout.on('data', (d) => process.stdout.write(d));
  serverProc.stderr.on('data', (d) => process.stderr.write(d));

  let browser;
  try {
    await waitForServer(BASE_URL);
    console.log('[e2e] Server is ready. Launching Chromium...');
    browser = await chromium.launch({ headless: true });

    // -----------------------------------------------------------------------
    // Journey 1: Full Happy-Path Browser Checkout + Refresh + Unlocked Check
    // -----------------------------------------------------------------------
    {
      console.log('[e2e] Journey 1: Full Pro monthly checkout + refresh');
      const user1 = await createEmulatorUser(`e2e_happy_${Date.now()}@folicue.ai`, 'TestPass123!');
      const context = await browser.newContext();
      const page = await context.newPage();
      const modeRef = { mode: 'success' };
      await installRazorpayCheckoutMock(page, modeRef);

      let createdOrderBody = null;
      let verifyResponseBody = null;
      page.on('pageerror', (err) => console.error('[e2e pageerror]', err.message));
      page.on('response', async (res) => {
        if (res.url().includes('/api/razorpay/create-order')) {
          const txt = await res.text().catch(() => '');
          console.log('[e2e create-order]', res.status(), txt);
          if (res.status() === 200) createdOrderBody = JSON.parse(txt);
        }
        if (res.url().includes('/api/razorpay/verify')) {
          const txt = await res.text().catch(() => '');
          console.log('[e2e verify]', res.status(), txt);
          if (res.status() === 200) verifyResponseBody = JSON.parse(txt);
        }
      });

      await signInInBrowser(page, user1.email, user1.password);
      await page.goto(`${BASE_URL}/pricing`, { waitUntil: 'domcontentloaded' });
      await page.getByRole('button', { name: /^Monthly$/i }).waitFor({ state: 'visible', timeout: 15000 });

      // Select Pro monthly & click Upgrade to Grower
      await page.getByRole('button', { name: /^Monthly$/i }).click();
      await page.getByRole('button', { name: /Upgrade to Grower/i }).first().click();

      // Click Continue to Razorpay · ₹199 and await both create-order and verify responses
      const payBtn = page.getByRole('button', { name: /Continue to Razorpay/i });
      await payBtn.waitFor({ state: 'visible', timeout: 10000 });
      const verifyPromise = page.waitForResponse(
        (res) => res.url().includes('/api/razorpay/verify') && res.request().method() === 'POST',
        { timeout: 15000 }
      );
      await payBtn.click();
      const verifyRes = await verifyPromise;
      const verifyBodyFromRes = await verifyRes.json().catch(() => null);
      console.log('[e2e verify direct]', verifyRes.status(), JSON.stringify(verifyBodyFromRes));
      verifyResponseBody = verifyBodyFromRes;

      assert(createdOrderBody, 'Expected /api/razorpay/create-order response');
      assert.equal(createdOrderBody.amount, 19900, 'Expected Pro monthly order amount 19900 paise');
      assert(verifyResponseBody?.success === true, 'Expected /api/razorpay/verify success: true');

      // Refresh browser and confirm server reports active Pro monthly subscription
      await page.reload({ waitUntil: 'domcontentloaded' });
      const statusRes = await fetch(`${BASE_URL}/api/subscription/status`, {
        headers: { Authorization: `Bearer ${user1.idToken}` },
      });
      const statusJson = await statusRes.json();
      assert.equal(statusJson.subscription.isPro, true);
      assert.equal(statusJson.subscription.planId, 'pro');
      assert.equal(statusJson.subscription.billingCycle, 'monthly');

      // Confirm paid features unlocked in UI (Current Plan badge or Grower active)
      await page.goto(`${BASE_URL}/pricing`, { waitUntil: 'domcontentloaded' });
      const currentPlanBtn = page.getByRole('button', { name: /Current Plan/i });
      await currentPlanBtn.first().waitFor({ state: 'visible', timeout: 15000 });
      assert((await currentPlanBtn.count()) >= 1, 'Expected Current Plan indicator after upgrade');

      await context.close();
      console.log('[e2e] ✓ Journey 1 passed');
    }

    // -----------------------------------------------------------------------
    // Journey 2: User closes checkout window (ondismiss) -> no entitlement
    // -----------------------------------------------------------------------
    {
      console.log('[e2e] Journey 2: User closes checkout window');
      const user2 = await createEmulatorUser(`e2e_dismiss_${Date.now()}@folicue.ai`, 'TestPass123!');
      const context = await browser.newContext();
      const page = await context.newPage();
      await installRazorpayCheckoutMock(page, { mode: 'dismiss' });

      await signInInBrowser(page, user2.email, user2.password);
      await page.goto(`${BASE_URL}/pricing`, { waitUntil: 'domcontentloaded' });
      await page.getByRole('button', { name: /Upgrade to Grower/i }).first().waitFor({ state: 'visible', timeout: 15000 });
      await page.getByRole('button', { name: /Upgrade to Grower/i }).first().click();
      await page.getByRole('button', { name: /Continue to Razorpay/i }).click();

      await page.getByText(/Checkout closed/i).waitFor({ state: 'visible', timeout: 8000 });
      const statusRes = await fetch(`${BASE_URL}/api/subscription/status`, {
        headers: { Authorization: `Bearer ${user2.idToken}` },
      });
      const statusJson = await statusRes.json();
      assert.equal(statusJson.subscription.isPro, false);

      await context.close();
      console.log('[e2e] ✓ Journey 2 passed');
    }

    // -----------------------------------------------------------------------
    // Journey 3: Payment fails -> no entitlement
    // -----------------------------------------------------------------------
    {
      console.log('[e2e] Journey 3: Payment fails');
      const user3 = await createEmulatorUser(`e2e_fail_${Date.now()}@folicue.ai`, 'TestPass123!');
      const context = await browser.newContext();
      const page = await context.newPage();
      await installRazorpayCheckoutMock(page, { mode: 'fail' });

      await signInInBrowser(page, user3.email, user3.password);
      await page.goto(`${BASE_URL}/pricing`, { waitUntil: 'domcontentloaded' });
      await page.getByRole('button', { name: /Upgrade to Grower/i }).first().waitFor({ state: 'visible', timeout: 15000 });
      await page.getByRole('button', { name: /Upgrade to Grower/i }).first().click();
      await page.getByRole('button', { name: /Continue to Razorpay/i }).click();

      await page.getByText(/declined/i).waitFor({ state: 'visible', timeout: 8000 });
      const statusRes = await fetch(`${BASE_URL}/api/subscription/status`, {
        headers: { Authorization: `Bearer ${user3.idToken}` },
      });
      const statusJson = await statusRes.json();
      assert.equal(statusJson.subscription.isPro, false);

      await context.close();
      console.log('[e2e] ✓ Journey 3 passed');
    }

    // -----------------------------------------------------------------------
    // Journey 4: Payment succeeds, browser closes before verify -> webhook activates
    // -----------------------------------------------------------------------
    {
      console.log('[e2e] Journey 4: Browser closes before verification -> webhook activates');
      const user4 = await createEmulatorUser(`e2e_close_verify_${Date.now()}@folicue.ai`, 'TestPass123!');
      const context = await browser.newContext();
      const page = await context.newPage();
      await installRazorpayCheckoutMock(page, { mode: 'close_before_verify' });

      await signInInBrowser(page, user4.email, user4.password);
      await page.goto(`${BASE_URL}/pricing`, { waitUntil: 'domcontentloaded' });
      await page.getByRole('button', { name: /Upgrade to Grower/i }).first().waitFor({ state: 'visible', timeout: 15000 });
      await page.getByRole('button', { name: /Upgrade to Grower/i }).first().click();
      await page.getByRole('button', { name: /Continue to Razorpay/i }).click();

      await page.waitForFunction(() => Boolean(window.__E2E_LAST_ORDER_ID__), null, { timeout: 8000 });
      const orderId = await page.evaluate(() => window.__E2E_LAST_ORDER_ID__);
      // Close browser tab immediately without calling /api/razorpay/verify
      await context.close();

      // Webhook arrives asynchronously from Razorpay
      const whRes = await sendWebhook(
        {
          entity: 'event',
          event: 'payment.captured',
          created_at: Math.floor(Date.now() / 1000),
          payload: {
            payment: {
              entity: {
                id: `pay_wh_${orderId.replace('order_', '')}`,
                order_id: orderId,
                amount: 19900,
                currency: 'INR',
                status: 'captured',
                method: 'upi',
              },
            },
          },
        },
        `evt_e2e_close_${Date.now()}`
      );
      assert.equal(whRes.status, 200);
      assert.equal(whRes.body.action, 'entitlement_activated');

      const statusRes = await fetch(`${BASE_URL}/api/subscription/status`, {
        headers: { Authorization: `Bearer ${user4.idToken}` },
      });
      const statusJson = await statusRes.json();
      assert.equal(statusJson.subscription.isPro, true);
      console.log('[e2e] ✓ Journey 4 passed');
    }

    // -----------------------------------------------------------------------
    // Journeys 5–10: Double verify, webhook-first, verify-first, multi-webhook,
    // cross-user hijack (403), and full refund revocation
    // -----------------------------------------------------------------------
    {
      console.log('[e2e] Journeys 5–10: Out-of-order, idempotency, hijack (403), refund');
      const userA = await createEmulatorUser(`e2e_userA_${Date.now()}@folicue.ai`, 'TestPass123!');
      const userB = await createEmulatorUser(`e2e_userB_${Date.now()}@folicue.ai`, 'TestPass123!');

      // Create order for userA
      const orderRes = await fetch(`${BASE_URL}/api/razorpay/create-order`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userA.idToken}`,
        },
        body: JSON.stringify({ planId: 'pro', billingCycle: 'monthly' }),
      });
      const order = await orderRes.json();
      const paymentId = `pay_e2e_multi_${order.orderId.replace('order_', '')}`;
      const sig = signPayment(order.orderId, paymentId);

      // Cross-user verify attempt -> 403
      const hijackRes = await fetch(`${BASE_URL}/api/razorpay/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userB.idToken}`,
        },
        body: JSON.stringify({
          razorpay_order_id: order.orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: sig,
        }),
      });
      assert.equal(hijackRes.status, 403, 'Expected 403 when userB tries to verify userA order');

      // Webhook arrives BEFORE browser verification
      const whEventId = `evt_e2e_before_${Date.now()}`;
      const wh1 = await sendWebhook(
        {
          entity: 'event',
          event: 'payment.captured',
          created_at: Math.floor(Date.now() / 1000),
          payload: {
            payment: {
              entity: {
                id: paymentId,
                order_id: order.orderId,
                amount: 19900,
                currency: 'INR',
                status: 'captured',
              },
            },
          },
        },
        whEventId
      );
      assert.equal(wh1.status, 200);

      // Duplicate webhook delivery -> skipped_duplicate
      const wh2 = await sendWebhook(
        {
          entity: 'event',
          event: 'payment.captured',
          created_at: Math.floor(Date.now() / 1000),
          payload: {
            payment: {
              entity: {
                id: paymentId,
                order_id: order.orderId,
                amount: 19900,
                currency: 'INR',
                status: 'captured',
              },
            },
          },
        },
        whEventId
      );
      assert.equal(wh2.status, 200);
      assert.equal(wh2.body.duplicate, true);

      // Browser verification arrives AFTER webhook & sent twice -> idempotent 200
      const v1 = await fetch(`${BASE_URL}/api/razorpay/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userA.idToken}`,
        },
        body: JSON.stringify({
          razorpay_order_id: order.orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: sig,
        }),
      });
      const v1Json = await v1.json();
      assert.equal(v1.status, 200);
      assert.equal(v1Json.success, true);

      const v2 = await fetch(`${BASE_URL}/api/razorpay/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userA.idToken}`,
        },
        body: JSON.stringify({
          razorpay_order_id: order.orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: sig,
        }),
      });
      const v2Json = await v2.json();
      assert.equal(v2.status, 200);
      assert.equal(v2Json.subscription.expiresAt, v1Json.subscription.expiresAt);

      // Full refund processed -> entitlement revoked
      const rfndRes = await sendWebhook(
        {
          entity: 'event',
          event: 'refund.processed',
          created_at: Math.floor(Date.now() / 1000),
          payload: {
            refund: {
              entity: {
                id: `rfnd_e2e_${Date.now()}`,
                payment_id: paymentId,
                amount: 19900,
                currency: 'INR',
                status: 'processed',
              },
            },
          },
        },
        `evt_e2e_rfnd_${Date.now()}`
      );
      assert.equal(rfndRes.status, 200);
      assert.equal(rfndRes.body.action, 'refund_processed');

      const afterRefund = await fetch(`${BASE_URL}/api/subscription/status`, {
        headers: { Authorization: `Bearer ${userA.idToken}` },
      });
      const afterRefundJson = await afterRefund.json();
      assert.equal(afterRefundJson.subscription.isPro, false);
      assert.equal(afterRefundJson.subscription.status, 'canceled');
      console.log('[e2e] ✓ Journeys 5–10 passed');
    }

    console.log('[e2e] ALL LEVEL 3 E2E JOURNEYS PASSED!');
  } finally {
    if (browser) await browser.close();
    if (process.platform === 'win32' && serverProc.pid) {
      spawn('taskkill', ['/pid', String(serverProc.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      serverProc.kill('SIGTERM');
    }
  }
  process.exit(0);
}

run().catch((err) => {
  console.error('[e2e] FAILED:', err);
  process.exit(1);
});
