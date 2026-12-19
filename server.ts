import 'dotenv/config';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import fs from 'fs';
import cron from 'node-cron';
import { firebaseAdmin } from './src/services/firebase-admin';
import { 
  createPaymentOrder, 
  verifyPayment, 
  verifyWebhookSignature, 
  processWebhookEvent, 
  getAuthoritativeSubscription, 
  getUserTransactions,
  PaymentVerificationError,
  OrderCreationError
} from './src/server/paymentService';
import { RazorpayWebhookEventSchema } from './src/services/paymentSchemas';
import {
  serverAnalyzePlantImage,
  serverDiagnosePlantDisease,
  serverGenerateSpeech,
  serverTranscribeAudio,
  serverGenerateThreadTitle,
  serverChatWithGardeningExpertStream,
  serverGuestHeroDemoScan
} from './src/server/geminiService';
import { authenticateUser, type AuthenticatedUser } from './src/server/authMiddleware';
import { rateLimitMutation } from './src/server/rateLimiter';
import { checkUserScanQuota, consumeUserScanQuota } from './src/server/scanQuotaService';
import { communityRouter } from './src/server/communityRoutes';
import { injectSeoIntoHtml } from './src/seo/pages';

// Extend Express Request interface for raw body and auth user
declare global {
  namespace Express {
    interface Request {
      rawBody?: Buffer;
      user?: AuthenticatedUser;
    }
  }
}

function createApp() {
  const app = express();

  // Trust first reverse-proxy hop (Render / Railway / Fly.io) for accurate req.ip & rate limiting
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // Baseline security headers (safe for Firebase Auth popups, Razorpay Checkout, and Vite assets)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Strict CORS for /api/* (allows requests without Origin such as server-to-server Razorpay webhooks)
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (!origin) {
      return next();
    }

    const allowedOrigins = new Set<string>();
    if (process.env.APP_URL) {
      allowedOrigins.add(process.env.APP_URL.replace(/\/+$/, ''));
    }
    if (process.env.NODE_ENV !== 'production') {
      allowedOrigins.add('http://localhost:3000');
      allowedOrigins.add('http://localhost:3001');
      allowedOrigins.add('http://localhost:5173');
      allowedOrigins.add('http://127.0.0.1:3000');
      allowedOrigins.add('http://127.0.0.1:3001');
      allowedOrigins.add('http://127.0.0.1:5173');
    }

    const normalizedOrigin = origin.replace(/\/+$/, '');
    if (allowedOrigins.has(normalizedOrigin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    }

    if (req.method === 'OPTIONS') {
      return res.sendStatus(204);
    }
    return next();
  });

  // JSON middleware with raw buffer capture for webhook HMAC verification
  app.use(express.json({
    limit: '15mb',
    verify: (req: any, _res, buf) => {
      req.rawBody = buf;
    }
  }));

  // Dynamic Firebase Service Worker to protect the API key from leaking in static files
  app.get('/firebase-messaging-sw.js', (req, res) => {
    try {
      const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
      let config = { apiKey: '', authDomain: '', projectId: '', storageBucket: '', messagingSenderId: '', appId: '' };
      if (fs.existsSync(configPath)) {
        try {
          config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
        } catch {}
      }

      const fbApiKey = process.env.VITE_FIREBASE_API_KEY || process.env.FIREBASE_API_KEY || config.apiKey || '';
      const fbAuthDomain = process.env.VITE_FIREBASE_AUTH_DOMAIN || process.env.FIREBASE_AUTH_DOMAIN || config.authDomain || '';
      const fbProjectId = process.env.VITE_FIREBASE_PROJECT_ID || process.env.FIREBASE_PROJECT_ID || config.projectId || '';
      const fbStorageBucket = process.env.VITE_FIREBASE_STORAGE_BUCKET || process.env.FIREBASE_STORAGE_BUCKET || config.storageBucket || '';
      const fbMessagingSenderId = process.env.VITE_FIREBASE_MESSAGING_SENDER_ID || process.env.FIREBASE_MESSAGING_SENDER_ID || config.messagingSenderId || '';
      const fbAppId = process.env.VITE_FIREBASE_APP_ID || process.env.FIREBASE_APP_ID || config.appId || '';
      
      res.setHeader('Content-Type', 'application/javascript');
      res.send(`// Give the service worker access to Firebase Messaging.
importScripts('https://www.gstatic.com/firebasejs/9.1.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/9.1.1/firebase-messaging-compat.js');

// Initialize the Firebase app in the service worker dynamically using server configuration.
firebase.initializeApp({
  apiKey: "${fbApiKey}",
  authDomain: "${fbAuthDomain}",
  projectId: "${fbProjectId}",
  storageBucket: "${fbStorageBucket}",
  messagingSenderId: "${fbMessagingSenderId}",
  appId: "${fbAppId}"
});

// Retrieve an instance of Firebase Messaging so that it can handle background messages.
const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  console.log('[firebase-messaging-sw.js] Received background message ', payload);
  const notificationTitle = (payload.notification && payload.notification.title) || 'Folicue Alert';
  const notificationOptions = {
    body: (payload.notification && payload.notification.body) || 'New botanical intelligence update.',
    icon: '/icon-192.png'
  };

  self.registration.showNotification(notificationTitle, notificationOptions);
});`);
    } catch (error) {
      console.error('Error generating dynamic service worker:', error);
      res.status(500).send('console.error("Failed to dynamically generate firebase service worker");');
    }
  });

  // Health check endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // ==========================================
  // Community Security & Mutation API
  // ==========================================
  app.use('/api/community', communityRouter);

  // ==========================================
  // Public Guest Demo Endpoints (1 scan/IP/day)
  // ==========================================
  const guestScanRateLimiter = rateLimitMutation({
    scope: 'guest-demo-scan',
    maxRequests: 1,
    windowMs: 24 * 60 * 60 * 1000,
  });

  const guestSpeechRateLimiter = rateLimitMutation({
    scope: 'guest-demo-speech',
    maxRequests: 3,
    windowMs: 24 * 60 * 60 * 1000,
  });

  app.post('/api/guest/scan', guestScanRateLimiter, async (req, res) => {
    try {
      const { image, mimeType, contextNotes } = req.body || {};
      if (typeof image !== 'string' || !image.trim()) {
        return res.status(400).json({ error: 'Image data is required for analysis.' });
      }
      if (image.length > 6_000_000) {
        return res.status(413).json({ error: 'Image payload is too large. Please upload a smaller photo.' });
      }
      const result = await serverGuestHeroDemoScan(
        image,
        typeof mimeType === 'string' ? mimeType : 'image/jpeg',
        typeof contextNotes === 'string' ? contextNotes.slice(0, 500) : undefined
      );
      res.json(result);
    } catch (err: any) {
      console.error('Guest demo scan error:', err);
      res.status(500).json({ error: err.message || 'Failed to analyze plant image.' });
    }
  });

  app.post('/api/guest/speech', guestSpeechRateLimiter, async (req, res) => {
    try {
      const { text } = req.body || {};
      if (typeof text !== 'string' || !text.trim()) {
        return res.status(400).json({ error: 'Text is required for speech synthesis.' });
      }
      const audio = await serverGenerateSpeech(text.trim().slice(0, 600));
      res.json({ audio });
    } catch (err: any) {
      console.error('Guest demo speech error:', err);
      res.status(500).json({ error: err.message || 'Failed to generate speech.' });
    }
  });

  const newsletterSubscribers = new Set<string>();
  const newsletterRateLimiter = rateLimitMutation({
    scope: 'newsletter-subscribe',
    maxRequests: 5,
    windowMs: 60 * 60 * 1000,
  });

  app.post('/api/newsletter/subscribe', newsletterRateLimiter, async (req, res) => {
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!rawEmail || rawEmail.length > 160 || !emailPattern.test(rawEmail)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    newsletterSubscribers.add(rawEmail);

    if (firebaseAdmin?.adminDb && (process.env.NODE_ENV !== 'test' || process.env.FIRESTORE_EMULATOR_HOST)) {
      try {
        await firebaseAdmin.adminDb
          .collection('newsletterSubscribers')
          .doc(rawEmail)
          .set(
            {
              email: rawEmail,
              source: 'landing_page',
              subscribed: true,
              subscribedAt: new Date().toISOString(),
            },
            { merge: true }
          );
      } catch (err) {
        console.warn('Could not persist newsletter subscriber to Firestore:', err);
      }
    }

    const baseUrl = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
    const unsubscribeUrl = `${baseUrl.replace(/\/+$/, '')}/api/newsletter/unsubscribe?email=${encodeURIComponent(rawEmail)}`;

    return res.status(200).json({
      success: true,
      message: `Subscribed! Seasonal care notes will be sent to ${rawEmail}. You can unsubscribe anytime.`,
      unsubscribeUrl,
    });
  });

  app.post('/api/newsletter/unsubscribe', newsletterRateLimiter, async (req, res) => {
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!rawEmail || rawEmail.length > 160 || !emailPattern.test(rawEmail)) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }

    newsletterSubscribers.delete(rawEmail);

    if (firebaseAdmin?.adminDb && (process.env.NODE_ENV !== 'test' || process.env.FIRESTORE_EMULATOR_HOST)) {
      try {
        await firebaseAdmin.adminDb
          .collection('newsletterSubscribers')
          .doc(rawEmail)
          .set(
            {
              email: rawEmail,
              subscribed: false,
              unsubscribedAt: new Date().toISOString(),
            },
            { merge: true }
          );
      } catch (err) {
        console.warn('Could not update newsletter unsubscribe status in Firestore:', err);
      }
    }

    return res.status(200).json({
      success: true,
      message: `${rawEmail} has been unsubscribed from promotional and seasonal care emails. Essential account and security emails remain active while your account is open.`,
    });
  });

  app.get('/api/newsletter/unsubscribe', async (req, res) => {
    const rawEmail = typeof req.query?.email === 'string' ? req.query.email.trim().toLowerCase() : '';
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!rawEmail || rawEmail.length > 160 || !emailPattern.test(rawEmail)) {
      return res.status(400).type('html').send('<h1>Invalid unsubscribe link</h1><p>Please provide a valid email address.</p>');
    }

    newsletterSubscribers.delete(rawEmail);
    if (firebaseAdmin?.adminDb && (process.env.NODE_ENV !== 'test' || process.env.FIRESTORE_EMULATOR_HOST)) {
      try {
        await firebaseAdmin.adminDb
          .collection('newsletterSubscribers')
          .doc(rawEmail)
          .set(
            {
              email: rawEmail,
              subscribed: false,
              unsubscribedAt: new Date().toISOString(),
            },
            { merge: true }
          );
      } catch (err) {
        console.warn('Could not update newsletter unsubscribe status in Firestore:', err);
      }
    }

    return res.status(200).type('html').send(
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Unsubscribed – Folicue</title></head><body style="font-family:sans-serif;max-width:520px;margin:60px auto;padding:24px;color:#202B26;"><h1>Unsubscribed</h1><p><strong>${rawEmail.replace(/[<>&"]/g, '')}</strong> has been removed from Folicue promotional and seasonal care emails.</p><p>Essential account-security emails remain active while you have an account.</p><p><a href="/" style="color:#2C4718;font-weight:600;">Return to Folicue</a></p></body></html>`
    );
  });

  // ==========================================
  // Server-Side Gemini Intelligence Endpoints
  // ==========================================
  const geminiRateLimiter = rateLimitMutation({
    scope: 'gemini',
    maxRequests: Number(process.env.GEMINI_RATE_LIMIT_MAX || 20),
    windowMs: 60 * 1000,
  });

  app.use('/api/gemini', authenticateUser, geminiRateLimiter);

  app.get('/api/gemini/quota', async (req, res) => {
    try {
      const quota = await checkUserScanQuota(req.user!.uid);
      res.json(quota);
    } catch (err: any) {
      console.error('Failed to read scan quota:', err);
      res.status(500).json({ error: 'Failed to retrieve monthly scan quota.' });
    }
  });

  app.post('/api/gemini/analyze', async (req, res) => {
    try {
      const { image } = req.body;
      if (!image) {
        return res.status(400).json({ error: 'Image data is required for analysis.' });
      }
      const quota = await checkUserScanQuota(req.user!.uid);
      if (!quota.allowed) {
        return res.status(429).json({
          error: `Monthly scan limit reached (${quota.used}/${quota.limit}). Upgrade to Grower for 30 scans per month.`,
          code: 'SCAN_QUOTA_EXCEEDED',
          used: quota.used,
          limit: quota.limit,
          remaining: 0,
          isPro: quota.isPro,
        });
      }
      const result = await serverAnalyzePlantImage(image);
      await consumeUserScanQuota(req.user!.uid);
      res.json(result);
    } catch (err: any) {
      console.error('Gemini image analysis error:', err);
      res.status(500).json({ error: err.message || 'Failed to analyze plant image.' });
    }
  });

  app.post('/api/gemini/diagnose', async (req, res) => {
    try {
      const { image } = req.body;
      if (!image) {
        return res.status(400).json({ error: 'Image data is required for diagnosis.' });
      }
      const quota = await checkUserScanQuota(req.user!.uid);
      if (!quota.allowed) {
        return res.status(429).json({
          error: `Monthly scan limit reached (${quota.used}/${quota.limit}). Upgrade to Grower for 30 scans per month.`,
          code: 'SCAN_QUOTA_EXCEEDED',
          used: quota.used,
          limit: quota.limit,
          remaining: 0,
          isPro: quota.isPro,
        });
      }
      const result = await serverDiagnosePlantDisease(image);
      await consumeUserScanQuota(req.user!.uid);
      res.json(result);
    } catch (err: any) {
      console.error('Gemini plant diagnosis error:', err);
      res.status(500).json({ error: err.message || 'Failed to diagnose plant disease.' });
    }
  });

  app.post('/api/gemini/speech', async (req, res) => {
    try {
      const { text } = req.body;
      if (!text) {
        return res.status(400).json({ error: 'Text is required for speech synthesis.' });
      }
      const audio = await serverGenerateSpeech(text);
      res.json({ audio });
    } catch (err: any) {
      console.error('Gemini speech error:', err);
      res.status(500).json({ error: err.message || 'Failed to generate speech.' });
    }
  });

  app.post('/api/gemini/transcribe', async (req, res) => {
    try {
      const { audio, mimeType } = req.body;
      if (!audio) {
        return res.status(400).json({ error: 'Audio data is required for transcription.' });
      }
      const text = await serverTranscribeAudio(audio, mimeType);
      res.json({ text });
    } catch (err: any) {
      console.error('Gemini transcription error:', err);
      res.status(500).json({ error: err.message || 'Failed to transcribe audio.' });
    }
  });

  app.post('/api/gemini/title', async (req, res) => {
    try {
      const { message, image } = req.body;
      const title = await serverGenerateThreadTitle(message || '', image);
      res.json({ title });
    } catch (err: any) {
      console.error('Gemini title generation error:', err);
      res.status(500).json({ error: err.message || 'Failed to generate thread title.' });
    }
  });

  app.post(
    '/api/gemini/chat',
    rateLimitMutation({ scope: 'gemini-chat', maxRequests: 12, windowMs: 60_000 }),
    async (req, res) => {
    try {
      const { message, history = [], gardenContext = '', image, isVoiceActive = false } = req.body;
      if (!message && !image) {
        return res.status(400).json({ error: 'Message or image is required.' });
      }

      // Server-side database check (when Firebase Admin is initialized and user is authenticated)
      let serverDbContext = '';
      const authHeader = req.headers.authorization;
      if (firebaseAdmin?.adminApp && authHeader?.startsWith('Bearer ')) {
        try {
          const token = authHeader.slice(7);
          const decoded = await firebaseAdmin.adminAuth.verifyIdToken(token);
          const plantsSnap = await firebaseAdmin.adminDb
            .collection('plants')
            .where('userId', '==', decoded.uid)
            .limit(20)
            .get();
          if (!plantsSnap.empty) {
            const plantLines = plantsSnap.docs.map((d) => {
              const p = d.data();
              return `- ${p.nickname || p.name} (${p.scientificName || 'Unknown species'}): Health ${p.healthScore ?? 'Unassessed'}%, Mood: ${p.mood || 'Unknown'}`;
            });
            serverDbContext = `SERVER_DATABASE_GARDEN_STATUS (${plantsSnap.size} plants):\n${plantLines.join('\n')}`;
          }
        } catch {
          // Fall back to client-provided Firestore context if Admin verification fails
        }
      }

      const now = new Date();
      const realWorldMeta = `REAL_WORLD_TIMESTAMP: ${now.toISOString()} (${now.toLocaleString('en-US', { month: 'long', year: 'numeric' })})`;
      const enrichedContext = [serverDbContext, gardenContext, realWorldMeta].filter(Boolean).join('\n\n');

      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();

      const stream = await serverChatWithGardeningExpertStream(
        message,
        history,
        enrichedContext,
        image,
        isVoiceActive
      );

      for await (const chunk of stream) {
        const text = chunk.text || '';
        if (text) {
          res.write(`data: ${JSON.stringify({ text })}\n\n`);
          (res as any).flush?.();
        }
      }

      res.write('data: [DONE]\n\n');
      res.end();
    } catch (err: any) {
      console.error('Gemini streaming chat error:', err);
      const rawMsg = String(err?.message || '');
      const isQuotaOrRate =
        err?.status === 429 ||
        rawMsg.includes('429') ||
        rawMsg.includes('RESOURCE_EXHAUSTED') ||
        rawMsg.toLowerCase().includes('quota');

      const friendlyMessage = isQuotaOrRate
        ? 'Sage is handling high demand right now. Please wait a few seconds and try again.'
        : 'Sage could not complete your request right now. Please try again.';

      if (!res.headersSent) {
        res.status(isQuotaOrRate ? 429 : 500).json({
          error: friendlyMessage,
          code: isQuotaOrRate ? 'RATE_LIMIT' : 'CHAT_ERROR',
          retryAfterSec: isQuotaOrRate ? 15 : undefined,
        });
      } else {
        res.write(`data: ${JSON.stringify({ error: friendlyMessage })}\n\n`);
        res.end();
      }
    }
  });

  // ==========================================
  // Server-Side Weather Proxy Endpoints
  // ==========================================

  app.get('/api/weather/current', async (req, res) => {
    try {
      const { lat, lon } = req.query;
      if (!lat || !lon) {
        return res.status(400).json({ error: 'Missing lat or lon query parameters.' });
      }

      const apiKey = process.env.OPENWEATHER_API_KEY || process.env.VITE_OPENWEATHER_API_KEY;
      if (!apiKey) {
        return res.status(500).json({ error: 'Weather API key not configured on server.' });
      }

      const response = await fetch(
        `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&appid=${apiKey}&units=metric`
      );

      if (!response.ok) {
        return res.status(response.status).json({ error: 'Failed to fetch weather from provider.' });
      }

      const data = await response.json();
      res.json({
        temp: Math.round(data.main.temp),
        condition: data.weather[0].main,
        icon: data.weather[0].icon,
        humidity: data.main.humidity,
        city: data.name
      });
    } catch (err: any) {
      console.error('Weather fetch error:', err);
      res.status(500).json({ error: err.message || 'Internal weather service error.' });
    }
  });

  app.get('/api/weather/forecast', async (req, res) => {
    try {
      const { lat, lon } = req.query;
      if (!lat || !lon) {
        return res.status(400).json({ error: 'Missing lat or lon query parameters.' });
      }

      const apiKey = process.env.OPENWEATHER_API_KEY || process.env.VITE_OPENWEATHER_API_KEY;
      if (!apiKey) {
        return res.json({ forecast: 'Forecast data unavailable (API key missing).' });
      }

      const response = await fetch(
        `https://api.openweathermap.org/data/2.5/forecast?lat=${lat}&lon=${lon}&appid=${apiKey}&units=metric`
      );

      if (!response.ok) {
        return res.json({ forecast: 'Forecast data currently unreachable.' });
      }

      const data = await response.json();
      const dailyForecasts = data.list.slice(0, 24);
      const avgHumidity = Math.round(dailyForecasts.reduce((acc: number, curr: any) => acc + curr.main.humidity, 0) / dailyForecasts.length);
      const maxTemp = Math.max(...dailyForecasts.map((f: any) => f.main.temp));
      const rainyIntervals = dailyForecasts.filter((f: any) => f.weather[0].main.toLowerCase().includes('rain')).length;

      const forecast = `3-DAY_PROJECTION:\n  - EXPECTED_PEAK_TEMP: ${Math.round(maxTemp)}°C\n  - AGGREGATE_HUMIDITY_INDEX: ${avgHumidity}%\n  - PRECIPITATION_PROBABILITY: ${rainyIntervals > 0 ? "HIGH" : "LOW"}`;
      res.json({ forecast });
    } catch (err: any) {
      console.error('Weather forecast fetch error:', err);
      res.json({ forecast: 'Error synthesizing forecast data.' });
    }
  });

  // 1. Razorpay Public Configuration
  app.get('/api/razorpay/config', (_req, res) => {
    const keyId = process.env.RAZORPAY_KEY_ID || process.env.VITE_RAZORPAY_KEY_ID || '';
    res.json({
      keyId,
      currency: 'INR'
    });
  });

  // 2. Authoritative Order Creation Endpoint (Protected)
  app.post('/api/razorpay/create-order', authenticateUser, async (req, res) => {
    try {
      const user = req.user!;
      const { planId = 'pro', billingCycle = 'yearly', idempotencyKey: bodyKey } = req.body;
      const headerKey =
        (req.headers['idempotency-key'] as string | undefined) ||
        (req.headers['x-idempotency-key'] as string | undefined);
      const idempotencyKey = (headerKey || (typeof bodyKey === 'string' ? bodyKey : undefined))?.trim();

      const orderResult = await createPaymentOrder({
        userId: user.uid,
        userEmail: user.email,
        planId,
        billingCycle,
        idempotencyKey
      });

      res.status(200).json(orderResult);
    } catch (err: any) {
      if (err instanceof OrderCreationError) {
        return res.status(err.statusCode).json({ error: err.message });
      }
      console.error('Unhandled order creation error:', err);
      res.status(500).json({ error: 'Failed to create payment order.' });
    }
  });

  // 3. Cryptographic Payment Verification Endpoint (Protected)
  app.post('/api/razorpay/verify', authenticateUser, async (req, res) => {
    try {
      const user = req.user!;
      const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

      const verificationResult = await verifyPayment({
        userId: user.uid,
        userEmail: user.email,
        razorpay_order_id,
        razorpay_payment_id,
        razorpay_signature
      });

      res.status(200).json(verificationResult);
    } catch (err: any) {
      if (err instanceof PaymentVerificationError) {
        return res.status(err.statusCode).json({ 
          error: err.message,
          verified: false 
        });
      }
      console.error('Unhandled verification error:', err);
      res.status(500).json({ 
        error: 'Payment verification failed due to internal server error.',
        verified: false 
      });
    }
  });

  // 4. Authoritative Subscription Status Endpoint (Protected)
  app.get('/api/subscription/status', authenticateUser, async (req, res) => {
    try {
      const subscription = await getAuthoritativeSubscription(req.user!.uid);
      res.status(200).json({ subscription });
    } catch (err) {
      console.error('Failed to get subscription status:', err);
      res.status(500).json({ error: 'Failed to fetch subscription status.' });
    }
  });

  // 5. Authoritative Transaction History Endpoint (Protected)
  app.get('/api/subscription/transactions', authenticateUser, async (req, res) => {
    try {
      const transactions = await getUserTransactions(req.user!.uid);
      res.status(200).json({ transactions });
    } catch (err) {
      console.error('Failed to get transactions:', err);
      res.status(500).json({ error: 'Failed to fetch transaction history.' });
    }
  });

  // 6. Razorpay Webhook Endpoint (Protected by HMAC Signature)
  app.post('/api/razorpay/webhook', async (req, res) => {
    const signature = req.headers['x-razorpay-signature'] as string;
    const eventId = req.headers['x-razorpay-event-id'] as string | undefined;

    if (!signature) {
      return res.status(400).json({ error: 'Missing x-razorpay-signature header' });
    }

    const rawBody = req.rawBody || Buffer.from(JSON.stringify(req.body));
    const isValidSignature = verifyWebhookSignature(rawBody, signature);

    if (!isValidSignature) {
      console.warn('Rejected webhook request with invalid HMAC signature.');
      return res.status(401).json({ error: 'Invalid webhook signature.' });
    }

    try {
      const parsedEvent = RazorpayWebhookEventSchema.safeParse(req.body);
      if (!parsedEvent.success) {
        console.warn('Unrecognized webhook payload structure:', parsedEvent.error.message);
        // Acknowledge to prevent unnecessary retries on unhandled event entities
        return res.status(200).json({ received: true, handled: false });
      }

      const result = await processWebhookEvent(parsedEvent.data, eventId);
      return res.status(200).json({ received: true, ...result });
    } catch (err: any) {
      if (err instanceof PaymentVerificationError && err.statusCode >= 400 && err.statusCode < 500) {
        console.warn('Rejected invalid webhook payload:', err.message);
        return res.status(err.statusCode).json({ error: err.message });
      }
      console.error('Error processing webhook event:', err);
      // Return 500 so gateway can retry transient failures
      return res.status(500).json({ error: 'Internal error processing webhook' });
    }
  });

  // CRON JOB: Process due plant reminders
  if (firebaseAdmin) {
    const reminderCronTask = cron.schedule('0 * * * *', async () => {
      try {
        const { adminDb, adminMessaging } = firebaseAdmin;
        const remindersRef = adminDb.collection('reminders');
        const now = new Date();
        
        const snapshot = await remindersRef
          .where('dueDate', '<=', now)
          .where('notified', '==', false)
          .get();

        if (snapshot.empty) return;

        const batch = adminDb.batch();

        for (const doc of snapshot.docs) {
          const reminderData = doc.data();
          const userId = reminderData.userId;
          const plantId = reminderData.plantId;
          const type = reminderData.type;

          const userDoc = await adminDb.collection('users').doc(userId).get();
          const fcmToken = userDoc.data()?.fcmToken;

          if (fcmToken) {
            const plantDoc = await adminDb.collection('plants').doc(plantId).get();
            const plantName = plantDoc.data()?.name || 'Your plant';

            try {
              await adminMessaging.send({
                token: fcmToken,
                notification: {
                  title: 'Plant Care Reminder 🌿',
                  body: `It's time to ${type} ${plantName}! 🌱`,
                },
                webpush: {
                  fcmOptions: {
                    link: process.env.APP_URL || 'http://localhost:3000'
                  }
                }
              });
              batch.update(doc.ref, { notified: true });
            } catch (err: any) {
              if (err.errorInfo?.code === 'messaging/registration-token-not-registered') {
                await adminDb.collection('users').doc(userId).update({ fcmToken: null });
              }
            }
          } else {
            batch.update(doc.ref, { notified: true });
          }
        }
        await batch.commit();
      } catch (err) {
        console.error("Error in reminder cron job:", err);
      }
    });
    app.locals.reminderCronTask = reminderCronTask;
  }

  // ==========================================
  // Account & Personal Data Deletion (Erasure)
  // ==========================================
  app.post('/api/account/delete', authenticateUser, async (req, res) => {
    const uid = req.user?.uid;
    const email = req.user?.email?.toLowerCase();
    if (!uid) {
      return res.status(401).json({ error: 'Authentication required to delete account.' });
    }

    const deletedCollections: string[] = [];

    if (firebaseAdmin?.adminDb) {
      const db = firebaseAdmin.adminDb;
      const deleteQueryDocs = async (collectionName: string, field: string, value: string) => {
        const snap = await db.collection(collectionName).where(field, '==', value).get();
        if (snap.empty) return;
        const batch = db.batch();
        snap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
        deletedCollections.push(collectionName);
      };

      try {
        await Promise.all([
          deleteQueryDocs('plants', 'userId', uid),
          deleteQueryDocs('reminders', 'userId', uid),
          deleteQueryDocs('chatThreads', 'userId', uid),
          deleteQueryDocs('notifications', 'userId', uid),
          deleteQueryDocs('fcmTokens', 'userId', uid),
          deleteQueryDocs('communityPosts', 'authorId', uid),
          deleteQueryDocs('communityComments', 'authorId', uid),
        ]);

        await Promise.all([
          db.collection('users').doc(uid).delete(),
          db.collection('scanQuotas').doc(uid).delete(),
        ]);
        deletedCollections.push('users', 'scanQuotas');

        if (email) {
          newsletterSubscribers.delete(email);
          await db.collection('newsletterSubscribers').doc(email).delete().catch(() => {});
        }
      } catch (err) {
        console.error('Error deleting Firestore user data:', err);
        return res.status(500).json({ error: 'Failed to erase all user data. Please contact support@folicue.com.' });
      }
    }

    if (firebaseAdmin?.adminAuth) {
      try {
        await firebaseAdmin.adminAuth.deleteUser(uid);
        deletedCollections.push('firebaseAuth');
      } catch (err) {
        console.error('Error deleting Firebase Auth user:', err);
        return res.status(500).json({ error: 'Could not delete authentication account. Please re-authenticate and retry.' });
      }
    }

    return res.status(200).json({
      success: true,
      deletedAt: new Date().toISOString(),
      deletedCollections,
      retainedForCompliance:
        'Razorpay payment transaction IDs and GST tax invoice records (if any) are retained only as required by applicable tax and accounting laws.',
    });
  });

  // Explicit JSON 404 for unmatched /api/* routes (before SPA fallback)
  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API route not found' });
  });

  // Global error-handling middleware
  app.use((err: any, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (res.headersSent) {
      return next(err);
    }
    if (err instanceof SyntaxError && (err as any).status === 400 && 'body' in err) {
      return res.status(400).json({ error: 'Invalid JSON payload' });
    }
    console.error('Unhandled server error:', err);
    const status = typeof err?.status === 'number' && err.status >= 400 && err.status < 600 ? err.status : 500;
    const message =
      process.env.NODE_ENV === 'production' && status === 500
        ? 'Internal server error'
        : err?.message || 'Internal server error';
    return res.status(status).json({ error: message });
  });

  return app;
}

async function startServer() {
  const app = createApp();
  const PORT = Number(process.env.PORT) || 3000;

  // Vite development middleware or static production serving
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    const indexHtmlPath = path.join(distPath, 'index.html');
    const indexHtml = fs.existsSync(indexHtmlPath) ? fs.readFileSync(indexHtmlPath, 'utf8') : '';

    app.use(express.static(distPath, { index: false }));
    app.get('*', (req, res) => {
      if (!indexHtml) {
        return res.sendFile(indexHtmlPath);
      }
      const siteUrl = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
      const renderedHtml = injectSeoIntoHtml(indexHtml, req.path, siteUrl);
      return res.type('html').send(renderedHtml);
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}, shutting down gracefully...`);
    const cronTask = app.locals.reminderCronTask as { stop?: () => void } | undefined;
    cronTask?.stop?.();

    const forceTimer = setTimeout(() => {
      console.error('Forced shutdown after 10s timeout.');
      process.exit(1);
    }, 10_000);
    forceTimer.unref();

    server.close(() => {
      clearTimeout(forceTimer);
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  return { app, server };
}

// Start server if run directly
if (process.env.NODE_ENV !== 'test') {
  startServer().catch(err => {
    console.error('Fatal server startup failure:', err);
    process.exit(1);
  });
}

export { createApp, startServer };
