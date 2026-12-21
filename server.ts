import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import fs from 'fs';
import { z } from 'zod';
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
import {
  authenticateUser,
  requireRecentAuth,
  requireRevocationCheck,
  requireVerifiedEmail,
  type AuthenticatedUser,
} from './src/server/authMiddleware';
import {
  AccountDeletionError,
  executeDurableAccountDeletion,
} from './src/server/accountDeletionService';
import { rateLimitMutation } from './src/server/rateLimiter';
import {
  checkUserScanQuota,
  commitUserScanQuota,
  consumeAiFeatureQuota,
  consumeUserScanQuota,
  releaseUserScanQuota,
  reserveUserScanQuota,
  AiQuotaExceededError,
  ScanQuotaExceededError,
  ScanQuotaUnavailableError,
  ScanReservationConflictError,
} from './src/server/scanQuotaService';
import {
  ChatRequestSchema,
  GuestScanRequestSchema,
  ImageAnalysisRequestSchema,
  MediaValidationError,
  SpeechRequestSchema,
  TitleRequestSchema,
  TranscribeRequestSchema,
  validateAndSanitizeImage,
  validateAudioPayload,
} from './src/server/aiValidation';
import { communityRouter } from './src/server/communityRoutes';
import {
  createNewsletterUnsubscribeToken,
  NewsletterTokenConfigError,
  verifyNewsletterUnsubscribeToken,
} from './src/server/newsletterToken';
import {
  NewsletterServiceError,
  subscribeNewsletter,
  unsubscribeNewsletter,
} from './src/server/newsletterService';
import {
  processDueReminders,
  ReminderSchedulerError,
  verifySchedulerRequest,
} from './src/server/reminderSchedulerService';
import {
  assertValidProductionEnv,
  getReadinessStatus,
} from './src/server/envValidation';
import {
  PERMISSIONS_POLICY_HEADER,
  apiRequestTimeout,
  buildContentSecurityPolicy,
  enforceAllowedApiMethods,
  logSecurityEvent,
  requestCorrelationMiddleware,
  shouldEnableHsts,
} from './src/server/securityAudit';
import { injectSeoIntoHtml } from './src/seo/pages';

// Extend Express Request interface for raw body, correlation ID, and auth user
declare global {
  namespace Express {
    interface Request {
      rawBody?: Buffer;
      requestId?: string;
      user?: AuthenticatedUser;
    }
  }
}

function createApp() {
  const app = express();

  // Trust first reverse-proxy hop (Render / Railway / Fly.io) for accurate req.ip & rate limiting
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // Request correlation IDs (X-Request-Id)
  app.use(requestCorrelationMiddleware);

  // Helmet security headers (COOP allows Firebase Auth Google OAuth popups)
  app.use(
    helmet({
      frameguard: { action: 'deny' },
      noSniff: true,
      referrerPolicy: {
        policy: 'strict-origin-when-cross-origin',
      },
      hsts: false,
      contentSecurityPolicy: false,
      crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
    })
  );

  // Tested CSP, Permissions-Policy, and HTTPS-verified HSTS
  app.use((req, res, next) => {
    res.setHeader('Content-Security-Policy', buildContentSecurityPolicy());
    res.setHeader('Permissions-Policy', PERMISSIONS_POLICY_HEADER);
    if (shouldEnableHsts(req)) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  // Explicit HTTP method restrictions and bounded request timeouts for /api/*
  app.use('/api', enforceAllowedApiMethods, apiRequestTimeout());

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
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Idempotency-Key, X-Request-Id');
    } else {
      logSecurityEvent({
        event: 'cors_disallowed_origin',
        severity: 'warn',
        requestId: req.requestId,
        ip: req.ip,
        method: req.method,
        path: req.originalUrl,
        detail: normalizedOrigin,
      });
    }

    if (req.method === 'OPTIONS') {
      return res.sendStatus(204);
    }
    return next();
  });

  // Route-scoped 7 MB JSON parser only for media-uploading AI endpoints
  app.use(
    [
      '/api/guest/scan',
      '/api/gemini/analyze',
      '/api/gemini/diagnose',
      '/api/gemini/transcribe',
      '/api/gemini/title',
      '/api/gemini/chat',
    ],
    express.json({ limit: '7mb' })
  );

  // Strict 256 KB global JSON limit for all other endpoints (with rawBody capture for webhooks)
  app.use(express.json({
    limit: '256kb',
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

      const fbConfig = {
        apiKey: process.env.VITE_FIREBASE_API_KEY || process.env.FIREBASE_API_KEY || config.apiKey || '',
        authDomain: process.env.VITE_FIREBASE_AUTH_DOMAIN || process.env.FIREBASE_AUTH_DOMAIN || config.authDomain || '',
        projectId: process.env.VITE_FIREBASE_PROJECT_ID || process.env.FIREBASE_PROJECT_ID || config.projectId || '',
        storageBucket: process.env.VITE_FIREBASE_STORAGE_BUCKET || process.env.FIREBASE_STORAGE_BUCKET || config.storageBucket || '',
        messagingSenderId: process.env.VITE_FIREBASE_MESSAGING_SENDER_ID || process.env.FIREBASE_MESSAGING_SENDER_ID || config.messagingSenderId || '',
        appId: process.env.VITE_FIREBASE_APP_ID || process.env.FIREBASE_APP_ID || config.appId || '',
      };

      res.setHeader('Content-Type', 'application/javascript');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.send(`// Give the service worker access to Firebase Messaging.
importScripts('https://www.gstatic.com/firebasejs/9.1.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/9.1.1/firebase-messaging-compat.js');

// Initialize the Firebase app in the service worker dynamically using server configuration.
firebase.initializeApp(${JSON.stringify(fbConfig, null, 2)});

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

  // Lightweight liveness probe (process is running)
  app.get('/api/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // Dependency readiness probe (never exposes secrets or internal error stacks)
  app.get('/api/ready', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const readiness = getReadinessStatus();
    return res.status(readiness.ready ? 200 : 503).json({
      status: readiness.ready ? 'ready' : 'not_ready',
      timestamp: new Date().toISOString(),
      checks: readiness.checks,
    });
  });

  // Global IP-based rate limit for anonymous /api/* traffic (authenticated traffic uses per-account limits)
  app.use(
    '/api',
    rateLimitMutation({
      scope: 'global-anonymous-ip',
      maxRequests: Number(process.env.ANON_GLOBAL_RATE_LIMIT_PER_MIN || 120),
      windowMs: 60_000,
      keyType: 'ip',
      skip: (req) =>
        req.path === '/razorpay/webhook' ||
        Boolean(req.headers.authorization && req.headers.authorization.startsWith('Bearer ')),
    })
  );

  // ==========================================
  // Community Security & Mutation API
  // ==========================================
  app.use('/api/community', communityRouter);

  // ==========================================
  // Public Guest Demo Endpoints (1 scan/IP/day)
  // ==========================================
  const guestScanRateLimiter = rateLimitMutation({
    scope: 'guest-demo-scan',
    maxRequests: Number(process.env.GUEST_SCAN_DAILY_LIMIT || 1),
    windowMs: 24 * 60 * 60 * 1000,
    keyType: 'ip',
  });

  const guestSpeechRateLimiter = rateLimitMutation({
    scope: 'guest-demo-speech',
    maxRequests: 3,
    windowMs: 24 * 60 * 60 * 1000,
    keyType: 'ip',
  });

  app.post('/api/guest/scan', guestScanRateLimiter, async (req, res) => {
    try {
      const parsed = GuestScanRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid guest scan request.' });
      }
      const sanitizedImage = await validateAndSanitizeImage(parsed.data.image);
      const result = await serverGuestHeroDemoScan(
        sanitizedImage.base64,
        sanitizedImage.mimeType,
        parsed.data.contextNotes
      );
      res.json(result);
    } catch (err: any) {
      if (err instanceof MediaValidationError) {
        return res.status(err.statusCode).json({ error: err.message });
      }
      console.error('Guest demo scan error:', err);
      res.status(500).json({ error: err.message || 'Failed to analyze plant image.' });
    }
  });

  app.post('/api/guest/speech', guestSpeechRateLimiter, async (req, res) => {
    try {
      const parsed = SpeechRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Text is required for speech synthesis.' });
      }
      const audio = await serverGenerateSpeech(parsed.data.text.slice(0, 600));
      res.json({ audio });
    } catch (err: any) {
      console.error('Guest demo speech error:', err);
      res.status(500).json({ error: err.message || 'Failed to generate speech.' });
    }
  });

  const newsletterRateLimiter = rateLimitMutation({
    scope: 'newsletter-subscribe',
    maxRequests: 5,
    windowMs: 60 * 60 * 1000,
    keyType: 'ip',
  });

  app.post('/api/newsletter/subscribe', newsletterRateLimiter, async (req, res) => {
    try {
      const result = await subscribeNewsletter(req.body?.email, { source: 'landing_page' });
      const baseUrl = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
      const unsubscribeToken = createNewsletterUnsubscribeToken(result.email);
      const unsubscribeUrl = `${baseUrl.replace(/\/+$/, '')}/api/newsletter/unsubscribe?token=${encodeURIComponent(unsubscribeToken)}`;

      return res.status(200).json({
        success: true,
        alreadySubscribed: result.alreadySubscribed,
        message: result.alreadySubscribed
          ? `${result.email} is already subscribed to seasonal care notes. You can unsubscribe anytime.`
          : `Subscribed! Seasonal care notes will be sent to ${result.email}. You can unsubscribe anytime.`,
        unsubscribeUrl,
      });
    } catch (err) {
      if (err instanceof NewsletterServiceError || err instanceof NewsletterTokenConfigError) {
        return res.status(err.statusCode).json({ error: err.message, code: err.code });
      }
      console.error('Unexpected newsletter subscription error:', err);
      return res.status(500).json({ error: 'Failed to process subscription request.' });
    }
  });

  const escapeHtml = (value: string): string =>
    value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  app.post(
    '/api/newsletter/unsubscribe',
    express.urlencoded({ extended: false, limit: '16kb' }),
    newsletterRateLimiter,
    async (req, res) => {
      const wantsHtml = Boolean(
        req.is('application/x-www-form-urlencoded') ||
          (req.headers.accept && req.headers.accept.includes('text/html') && !req.headers.accept.includes('application/json'))
      );

      const rawToken =
        typeof req.body?.token === 'string'
          ? req.body.token.trim()
          : typeof req.query?.token === 'string'
            ? req.query.token.trim()
            : '';

      let targetEmail: string | null = null;

      if (rawToken) {
        let verified = null;
        try {
          verified = verifyNewsletterUnsubscribeToken(rawToken);
        } catch (err) {
          if (err instanceof NewsletterTokenConfigError) {
            if (wantsHtml) {
              return res
                .status(err.statusCode)
                .type('html')
                .send(
                  '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Service Unavailable – Folicue</title></head><body style="font-family:sans-serif;max-width:520px;margin:60px auto;padding:24px;color:#202B26;"><h1>Temporarily unavailable</h1><p>Unsubscribe links cannot be verified right now. Please try again later.</p><p><a href="/" style="color:#2C4718;font-weight:600;">Return to Folicue</a></p></body></html>'
                );
            }
            return res.status(err.statusCode).json({ error: err.message, code: err.code });
          }
          throw err;
        }

        if (!verified) {
          if (wantsHtml) {
            return res
              .status(400)
              .type('html')
              .send(
                '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Invalid Unsubscribe Link – Folicue</title></head><body style="font-family:sans-serif;max-width:520px;margin:60px auto;padding:24px;color:#202B26;"><h1>Invalid or expired unsubscribe link</h1><p>This unsubscribe link is invalid or has expired. Please use a recent email link or manage your preferences in Account Settings.</p><p><a href="/" style="color:#2C4718;font-weight:600;">Return to Folicue</a></p></body></html>'
              );
          }
          return res.status(400).json({ error: 'Invalid or expired unsubscribe token.' });
        }
        targetEmail = verified.email;
      } else {
        // Authenticated user unsubscribing their own account email from Profile settings
        const authHeader = req.headers.authorization;
        if (authHeader && authHeader.startsWith('Bearer ') && firebaseAdmin?.adminAuth) {
          const idToken = authHeader.slice(7).trim();
          try {
            const decoded = await firebaseAdmin.adminAuth.verifyIdToken(idToken);
            if (typeof decoded.email === 'string' && decoded.email.trim()) {
              targetEmail = decoded.email.trim().toLowerCase();
            }
          } catch {
            // Fall through to 401
          }
        }
      }

      if (!targetEmail) {
        if (wantsHtml) {
          return res
            .status(401)
            .type('html')
            .send(
              '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Authorization Required – Folicue</title></head><body style="font-family:sans-serif;max-width:520px;margin:60px auto;padding:24px;color:#202B26;"><h1>Authorization required</h1><p>A valid unsubscribe token or signed-in session is required to unsubscribe.</p><p><a href="/" style="color:#2C4718;font-weight:600;">Return to Folicue</a></p></body></html>'
            );
        }
        return res.status(401).json({ error: 'Valid unsubscribe token or authentication required.' });
      }

      try {
        await unsubscribeNewsletter(targetEmail);
      } catch (err) {
        if (err instanceof NewsletterServiceError) {
          if (wantsHtml) {
            return res
              .status(err.statusCode)
              .type('html')
              .send(
                '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Service Unavailable – Folicue</title></head><body style="font-family:sans-serif;max-width:520px;margin:60px auto;padding:24px;color:#202B26;"><h1>Could not update preference</h1><p>We could not save your unsubscribe preference right now. Please try again in a moment.</p><p><a href="/" style="color:#2C4718;font-weight:600;">Return to Folicue</a></p></body></html>'
              );
          }
          return res.status(err.statusCode).json({ error: err.message, code: err.code });
        }
        throw err;
      }

      if (wantsHtml) {
        return res
          .status(200)
          .type('html')
          .send(
            `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Unsubscribed – Folicue</title></head><body style="font-family:sans-serif;max-width:520px;margin:60px auto;padding:24px;color:#202B26;"><h1>Unsubscribed</h1><p><strong>${escapeHtml(targetEmail)}</strong> has been removed from Folicue promotional and seasonal care emails.</p><p>Essential account-security emails remain active while you have an account.</p><p><a href="/" style="color:#2C4718;font-weight:600;">Return to Folicue</a></p></body></html>`
          );
      }

      return res.status(200).json({
        success: true,
        message: `${targetEmail} has been unsubscribed from promotional and seasonal care emails. Essential account and security emails remain active while your account is open.`,
      });
    }
  );

  // GET displays a confirmation page only; never mutates state (prevents link-scanner auto-unsubscribe)
  app.get('/api/newsletter/unsubscribe', async (req, res) => {
    const rawToken = typeof req.query?.token === 'string' ? req.query.token.trim() : '';
    let verified = null;
    try {
      verified = rawToken ? verifyNewsletterUnsubscribeToken(rawToken) : null;
    } catch (err) {
      if (err instanceof NewsletterTokenConfigError) {
        return res
          .status(err.statusCode)
          .type('html')
          .send(
            '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Service Unavailable – Folicue</title></head><body style="font-family:sans-serif;max-width:520px;margin:60px auto;padding:24px;color:#202B26;"><h1>Temporarily unavailable</h1><p>Unsubscribe links cannot be verified right now. Please try again later.</p><p><a href="/" style="color:#2C4718;font-weight:600;">Return to Folicue</a></p></body></html>'
          );
      }
      throw err;
    }

    if (!verified) {
      return res
        .status(400)
        .type('html')
        .send(
          '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Invalid Unsubscribe Link – Folicue</title></head><body style="font-family:sans-serif;max-width:520px;margin:60px auto;padding:24px;color:#202B26;"><h1>Invalid or expired unsubscribe link</h1><p>This unsubscribe link is invalid or has expired. Please use a recent email link or manage your email preferences in Account Settings.</p><p><a href="/" style="color:#2C4718;font-weight:600;">Return to Folicue</a></p></body></html>'
        );
    }

    return res.status(200).type('html').send(
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Confirm Unsubscribe – Folicue</title></head><body style="font-family:sans-serif;max-width:520px;margin:60px auto;padding:24px;color:#202B26;"><h1>Confirm Unsubscribe</h1><p>Do you want to unsubscribe <strong>${escapeHtml(verified.email)}</strong> from Folicue promotional and seasonal care emails?</p><p style="color:#4B5E52;font-size:14px;">Essential account-security emails remain active while you have an account.</p><form method="POST" action="/api/newsletter/unsubscribe" style="margin-top:20px;"><input type="hidden" name="token" value="${escapeHtml(rawToken)}" /><button type="submit" style="background:#2C4718;color:#FEFEFE;border:none;border-radius:999px;padding:12px 24px;font-size:15px;font-weight:600;cursor:pointer;">Confirm Unsubscribe</button></form><p style="margin-top:20px;"><a href="/" style="color:#2C4718;font-weight:600;">Cancel and return to Folicue</a></p></body></html>`
    );
  });

  // ==========================================
  // Server-Side Gemini Intelligence Endpoints
  // ==========================================
  const geminiRateLimiter = rateLimitMutation({
    scope: 'gemini',
    maxRequests: Number(process.env.GEMINI_RATE_LIMIT_MAX || 20),
    windowMs: 60 * 1000,
    keyType: 'user',
  });
  const plantAnalysisRateLimiter = rateLimitMutation({
    scope: 'gemini-plant-analysis',
    maxRequests: Number(process.env.GEMINI_ANALYSIS_RATE_LIMIT_PER_MIN || 8),
    windowMs: 60 * 1000,
    keyType: 'user',
  });
  const speechGenRateLimiter = rateLimitMutation({
    scope: 'gemini-speech',
    maxRequests: 5,
    windowMs: 60 * 1000,
    keyType: 'user',
  });
  const transcribeRateLimiter = rateLimitMutation({
    scope: 'gemini-transcribe',
    maxRequests: 5,
    windowMs: 60 * 1000,
    keyType: 'user',
  });

  app.use('/api/gemini', authenticateUser, geminiRateLimiter);

  app.get('/api/gemini/quota', async (req, res) => {
    try {
      const quota = await checkUserScanQuota(req.user!.uid);
      res.json(quota);
    } catch (err: any) {
      if (err instanceof ScanQuotaUnavailableError) {
        return res.status(503).json({ error: err.message, code: err.code });
      }
      console.error('Failed to read scan quota:', err);
      res.status(500).json({ error: 'Failed to retrieve monthly scan quota.' });
    }
  });

  app.post('/api/gemini/analyze', requireVerifiedEmail, plantAnalysisRateLimiter, async (req, res) => {
    try {
      const parsed = ImageAnalysisRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Image data is required for analysis.' });
      }
      const idempotencyKey = typeof req.headers['x-idempotency-key'] === 'string'
        ? req.headers['x-idempotency-key'].trim() || undefined
        : undefined;
      const reservation = await reserveUserScanQuota(req.user!.uid, idempotencyKey, {
        operation: 'analyze',
      });
      if (reservation.isReplay) {
        if (reservation.cachedResult !== undefined && reservation.cachedResult !== null) {
          res.setHeader('X-Idempotency-Replay', 'true');
          return res.status(200).json(reservation.cachedResult);
        }
        return res.status(409).json({
          error: 'This idempotency key has already been used.',
          code: 'IDEMPOTENCY_KEY_ALREADY_USED',
        });
      }
      if (reservation.inProgress || !reservation.shouldExecute) {
        return res.status(409).json({
          error: 'A scan request with this idempotency key is already in progress.',
          code: 'RESERVATION_IN_PROGRESS',
        });
      }
      try {
        const sanitizedImage = await validateAndSanitizeImage(parsed.data.image);
        const result = await serverAnalyzePlantImage(sanitizedImage.base64);
        await commitUserScanQuota(req.user!.uid, reservation.reservationId, {
          leaseToken: reservation.leaseToken,
          result,
        });
        res.json(result);
      } catch (innerErr) {
        await releaseUserScanQuota(req.user!.uid, reservation.reservationId, {
          leaseToken: reservation.leaseToken,
        }).catch((releaseErr) =>
          console.error('Failed to release scan quota reservation:', releaseErr)
        );
        throw innerErr;
      }
    } catch (err: any) {
      if (err instanceof MediaValidationError) {
        return res.status(err.statusCode).json({ error: err.message });
      }
      if (err instanceof ScanQuotaUnavailableError) {
        return res.status(503).json({ error: err.message, code: err.code });
      }
      if (err instanceof ScanReservationConflictError) {
        return res.status(err.statusCode).json({ error: err.message, code: err.code });
      }
      if (err instanceof ScanQuotaExceededError) {
        return res.status(429).json({
          error: err.message,
          code: 'SCAN_QUOTA_EXCEEDED',
          used: err.used,
          limit: err.limit,
          remaining: 0,
          isPro: err.isPro,
        });
      }
      console.error('Gemini image analysis error:', err);
      res.status(500).json({ error: err.message || 'Failed to analyze plant image.' });
    }
  });

  app.post('/api/gemini/diagnose', requireVerifiedEmail, plantAnalysisRateLimiter, async (req, res) => {
    try {
      const parsed = ImageAnalysisRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Image data is required for diagnosis.' });
      }
      const idempotencyKey = typeof req.headers['x-idempotency-key'] === 'string'
        ? req.headers['x-idempotency-key'].trim() || undefined
        : undefined;
      const reservation = await reserveUserScanQuota(req.user!.uid, idempotencyKey, {
        operation: 'diagnose',
      });
      if (reservation.isReplay) {
        if (reservation.cachedResult !== undefined && reservation.cachedResult !== null) {
          res.setHeader('X-Idempotency-Replay', 'true');
          return res.status(200).json(reservation.cachedResult);
        }
        return res.status(409).json({
          error: 'This idempotency key has already been used.',
          code: 'IDEMPOTENCY_KEY_ALREADY_USED',
        });
      }
      if (reservation.inProgress || !reservation.shouldExecute) {
        return res.status(409).json({
          error: 'A diagnosis request with this idempotency key is already in progress.',
          code: 'RESERVATION_IN_PROGRESS',
        });
      }
      try {
        const sanitizedImage = await validateAndSanitizeImage(parsed.data.image);
        const result = await serverDiagnosePlantDisease(sanitizedImage.base64);
        await commitUserScanQuota(req.user!.uid, reservation.reservationId, {
          leaseToken: reservation.leaseToken,
          result,
        });
        res.json(result);
      } catch (innerErr) {
        await releaseUserScanQuota(req.user!.uid, reservation.reservationId, {
          leaseToken: reservation.leaseToken,
        }).catch((releaseErr) =>
          console.error('Failed to release scan quota reservation:', releaseErr)
        );
        throw innerErr;
      }
    } catch (err: any) {
      if (err instanceof MediaValidationError) {
        return res.status(err.statusCode).json({ error: err.message });
      }
      if (err instanceof ScanQuotaUnavailableError) {
        return res.status(503).json({ error: err.message, code: err.code });
      }
      if (err instanceof ScanReservationConflictError) {
        return res.status(err.statusCode).json({ error: err.message, code: err.code });
      }
      if (err instanceof ScanQuotaExceededError) {
        return res.status(429).json({
          error: err.message,
          code: 'SCAN_QUOTA_EXCEEDED',
          used: err.used,
          limit: err.limit,
          remaining: 0,
          isPro: err.isPro,
        });
      }
      console.error('Gemini plant diagnosis error:', err);
      res.status(500).json({ error: err.message || 'Failed to diagnose plant disease.' });
    }
  });

  app.post('/api/gemini/speech', requireVerifiedEmail, speechGenRateLimiter, async (req, res) => {
    try {
      const parsed = SpeechRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Text is required for speech synthesis.' });
      }
      await consumeAiFeatureQuota(req.user!.uid, 'speech');
      const audio = await serverGenerateSpeech(parsed.data.text);
      res.json({ audio });
    } catch (err: any) {
      if (err instanceof AiQuotaExceededError) {
        return res.status(429).json({
          error: err.message,
          code: 'AI_QUOTA_EXCEEDED',
          feature: err.feature,
          used: err.used,
          limit: err.limit,
        });
      }
      console.error('Gemini speech error:', err);
      res.status(500).json({ error: err.message || 'Failed to generate speech.' });
    }
  });

  app.post('/api/gemini/transcribe', requireVerifiedEmail, transcribeRateLimiter, async (req, res) => {
    try {
      const parsed = TranscribeRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Audio data is required for transcription.' });
      }
      const validatedAudio = validateAudioPayload(parsed.data.audio, parsed.data.mimeType);
      await consumeAiFeatureQuota(req.user!.uid, 'transcribe');
      const text = await serverTranscribeAudio(validatedAudio.base64, validatedAudio.mimeType);
      res.json({ text });
    } catch (err: any) {
      if (err instanceof MediaValidationError) {
        return res.status(err.statusCode).json({ error: err.message });
      }
      if (err instanceof AiQuotaExceededError) {
        return res.status(429).json({
          error: err.message,
          code: 'AI_QUOTA_EXCEEDED',
          feature: err.feature,
          used: err.used,
          limit: err.limit,
        });
      }
      console.error('Gemini transcription error:', err);
      res.status(500).json({ error: err.message || 'Failed to transcribe audio.' });
    }
  });

  app.post('/api/gemini/title', requireVerifiedEmail, async (req, res) => {
    try {
      const parsed = TitleRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid thread title request.' });
      }
      const sanitizedImage = parsed.data.image
        ? (await validateAndSanitizeImage(parsed.data.image)).base64
        : undefined;
      await consumeAiFeatureQuota(req.user!.uid, 'title');
      const title = await serverGenerateThreadTitle(parsed.data.message, sanitizedImage);
      res.json({ title });
    } catch (err: any) {
      if (err instanceof MediaValidationError) {
        return res.status(err.statusCode).json({ error: err.message });
      }
      if (err instanceof AiQuotaExceededError) {
        return res.status(429).json({
          error: err.message,
          code: 'AI_QUOTA_EXCEEDED',
          feature: err.feature,
          used: err.used,
          limit: err.limit,
        });
      }
      console.error('Gemini title generation error:', err);
      res.status(500).json({ error: err.message || 'Failed to generate thread title.' });
    }
  });

  app.post(
    '/api/gemini/chat',
    requireVerifiedEmail,
    rateLimitMutation({ scope: 'gemini-chat', maxRequests: 12, windowMs: 60_000, keyType: 'user' }),
    async (req, res) => {
    try {
      const parsed = ChatRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid chat request.' });
      }
      const { message, history, gardenContext, image, isVoiceActive = false } = parsed.data;
      const sanitizedImage = image ? (await validateAndSanitizeImage(image)).base64 : undefined;
      await consumeAiFeatureQuota(req.user!.uid, 'chat');

      // Server-side database check (using req.user.uid already verified by authenticateUser)
      let serverDbContext = '';
      if (firebaseAdmin?.adminDb && req.user?.uid) {
        try {
          const plantsSnap = await firebaseAdmin.adminDb
            .collection('plants')
            .where('userId', '==', req.user.uid)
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
          // Fall back to client-provided Firestore context if DB lookup fails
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
        sanitizedImage,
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
  // Server-Side Weather Proxy Endpoints (30/min per IP)
  // ==========================================
  const weatherRateLimiter = rateLimitMutation({
    scope: 'weather-proxy',
    maxRequests: 30,
    windowMs: 60_000,
    keyType: 'ip',
  });

  const CoordinateSchema = z.object({
    lat: z.coerce.number().finite().min(-90).max(90),
    lon: z.coerce.number().finite().min(-180).max(180),
  });

  const OpenWeatherCurrentSchema = z.object({
    main: z.object({
      temp: z.number().finite(),
      humidity: z.number().finite(),
    }),
    weather: z
      .array(
        z.object({
          main: z.string(),
          icon: z.string(),
        })
      )
      .min(1),
    name: z.string().default('Unknown'),
  });

  const OpenWeatherForecastSchema = z.object({
    list: z
      .array(
        z.object({
          main: z.object({
            temp: z.number().finite(),
            humidity: z.number().finite(),
          }),
          weather: z
            .array(
              z.object({
                main: z.string(),
              })
            )
            .min(1),
        })
      )
      .min(1),
  });

  const WEATHER_UPSTREAM_TIMEOUT_MS = 5000;

  async function fetchOpenWeatherJson(
    endpointPath: '/data/2.5/weather' | '/data/2.5/forecast',
    coords: { lat: number; lon: number },
    apiKey: string
  ): Promise<{ ok: true; data: unknown } | { ok: false; status: number }> {
    const url = new URL(`https://api.openweathermap.org${endpointPath}`);
    url.search = new URLSearchParams({
      lat: String(coords.lat),
      lon: String(coords.lon),
      appid: apiKey,
      units: 'metric',
    }).toString();

    const response = await fetch(url.toString(), {
      signal: AbortSignal.timeout(WEATHER_UPSTREAM_TIMEOUT_MS),
    });

    if (!response.ok) {
      return { ok: false, status: response.status };
    }
    const data = await response.json();
    return { ok: true, data };
  }

  app.get('/api/weather/current', weatherRateLimiter, async (req, res) => {
    const hasRawCoords =
      typeof req.query.lat === 'string' &&
      req.query.lat.trim().length > 0 &&
      typeof req.query.lon === 'string' &&
      req.query.lon.trim().length > 0;
    const parsedCoords = hasRawCoords ? CoordinateSchema.safeParse(req.query) : null;
    if (!parsedCoords?.success) {
      return res.status(400).json({ error: 'Valid lat (-90..90) and lon (-180..180) coordinates are required.' });
    }
    const coords = { lat: Number(parsedCoords.data.lat), lon: Number(parsedCoords.data.lon) };

    const apiKey = process.env.OPENWEATHER_API_KEY?.trim();
    if (!apiKey) {
      return res.status(503).json({ error: 'Weather service is not configured.' });
    }

    try {
      const upstream = await fetchOpenWeatherJson('/data/2.5/weather', coords, apiKey);
      if (upstream.ok === false) {
        console.warn('[weather] Upstream current weather failed with status:', upstream.status);
        return res.status(502).json({ error: 'Weather service is temporarily unavailable.' });
      }

      const parsedData = OpenWeatherCurrentSchema.safeParse(upstream.data);
      if (!parsedData.success) {
        console.warn('[weather] Invalid upstream current weather payload');
        return res.status(502).json({ error: 'Weather service returned an invalid response.' });
      }

      const data = parsedData.data;
      return res.json({
        temp: Math.round(data.main.temp),
        condition: data.weather[0].main,
        icon: data.weather[0].icon,
        humidity: data.main.humidity,
        city: data.name,
      });
    } catch (err: any) {
      const isTimeout = err?.name === 'TimeoutError' || err?.name === 'AbortError';
      console.error('[weather] Current weather fetch error:', err?.name || err?.message || err);
      return res.status(isTimeout ? 504 : 502).json({
        error: isTimeout
          ? 'Weather service request timed out. Please try again.'
          : 'Weather service is temporarily unavailable.',
      });
    }
  });

  app.get('/api/weather/forecast', weatherRateLimiter, async (req, res) => {
    const hasRawCoords =
      typeof req.query.lat === 'string' &&
      req.query.lat.trim().length > 0 &&
      typeof req.query.lon === 'string' &&
      req.query.lon.trim().length > 0;
    const parsedCoords = hasRawCoords ? CoordinateSchema.safeParse(req.query) : null;
    if (!parsedCoords?.success) {
      return res.status(400).json({ error: 'Valid lat (-90..90) and lon (-180..180) coordinates are required.' });
    }
    const coords = { lat: Number(parsedCoords.data.lat), lon: Number(parsedCoords.data.lon) };

    const apiKey = process.env.OPENWEATHER_API_KEY?.trim();
    if (!apiKey) {
      return res.status(503).json({ error: 'Weather forecast service is not configured.' });
    }

    try {
      const upstream = await fetchOpenWeatherJson('/data/2.5/forecast', coords, apiKey);
      if (upstream.ok === false) {
        console.warn('[weather] Upstream forecast failed with status:', upstream.status);
        return res.status(502).json({ error: 'Weather forecast service is temporarily unavailable.' });
      }

      const parsedData = OpenWeatherForecastSchema.safeParse(upstream.data);
      if (!parsedData.success) {
        console.warn('[weather] Invalid upstream forecast payload');
        return res.status(502).json({ error: 'Weather forecast service returned an invalid response.' });
      }

      const dailyForecasts = parsedData.data.list.slice(0, 24);
      const avgHumidity = Math.round(
        dailyForecasts.reduce((acc, curr) => acc + curr.main.humidity, 0) / dailyForecasts.length
      );
      const maxTemp = Math.max(...dailyForecasts.map((f) => f.main.temp));
      const rainyIntervals = dailyForecasts.filter((f) =>
        f.weather[0].main.toLowerCase().includes('rain')
      ).length;

      const forecast = `3-DAY_PROJECTION:\n  - EXPECTED_PEAK_TEMP: ${Math.round(maxTemp)}°C\n  - AGGREGATE_HUMIDITY_INDEX: ${avgHumidity}%\n  - PRECIPITATION_PROBABILITY: ${rainyIntervals > 0 ? 'HIGH' : 'LOW'}`;
      return res.json({ forecast });
    } catch (err: any) {
      const isTimeout = err?.name === 'TimeoutError' || err?.name === 'AbortError';
      console.error('[weather] Forecast fetch error:', err?.name || err?.message || err);
      return res.status(isTimeout ? 504 : 502).json({
        error: isTimeout
          ? 'Weather forecast request timed out.'
          : 'Weather forecast service is temporarily unavailable.',
      });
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

  // 2. Authoritative Order Creation Endpoint (Protected, Verified Email Required, 5/10min per user)
  const paymentOrderRateLimiter = rateLimitMutation({
    scope: 'razorpay-create-order',
    maxRequests: 5,
    windowMs: 10 * 60 * 1000,
    keyType: 'user',
  });

  app.post('/api/razorpay/create-order', authenticateUser, requireVerifiedEmail, paymentOrderRateLimiter, async (req, res) => {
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

  // 3. Cryptographic Payment Verification Endpoint (Protected, Verified Email Required)
  app.post('/api/razorpay/verify', authenticateUser, requireVerifiedEmail, async (req, res) => {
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

  // ==========================================
  // External Scheduler: Process Due Plant Care Reminders
  // Designed for Google Cloud Scheduler (HTTP POST with x-scheduler-secret or Bearer SCHEDULER_SECRET).
  // Replaces in-process node-cron so reminders run reliably across restarts and horizontal scaling.
  // ==========================================
  app.post('/api/internal/reminders/process', async (req, res) => {
    try {
      verifySchedulerRequest(req);
      const maxBatchRaw = Number(req.body?.maxBatch);
      const maxBatch = Number.isFinite(maxBatchRaw) && maxBatchRaw > 0 ? Math.floor(maxBatchRaw) : undefined;
      const summary = await processDueReminders({ maxBatch });
      return res.status(200).json({
        success: true,
        ...summary,
      });
    } catch (err) {
      if (err instanceof ReminderSchedulerError) {
        return res.status(err.statusCode).json({
          error: err.message,
          code: err.code,
        });
      }
      console.error('Error processing scheduled reminders:', err);
      return res.status(500).json({
        error: 'Failed to process scheduled reminders.',
      });
    }
  });

  // ==========================================
  // Account & Personal Data Deletion (Erasure)
  // Requires revocation check, recent auth (auth_time <= 5m), and explicit "DELETE" confirmation.
  // ==========================================
  app.post(
    '/api/account/delete',
    authenticateUser,
    requireRevocationCheck,
    requireRecentAuth(),
    async (req, res) => {
      const uid = req.user?.uid;
      const email = req.user?.email?.toLowerCase();
      if (!uid) {
        return res.status(401).json({ error: 'Authentication required to delete account.' });
      }

      const confirmation = typeof req.body?.confirmation === 'string' ? req.body.confirmation.trim() : '';
      if (confirmation !== 'DELETE') {
        return res.status(400).json({
          error: 'Explicit confirmation ("DELETE") is required to permanently delete your account.',
          code: 'CONFIRMATION_REQUIRED',
        });
      }

      try {
        const result = await executeDurableAccountDeletion({
          uid,
          email,
        });

        return res.status(200).json({
          success: true,
          jobId: result.jobId,
          status: result.status,
          deletedAt: result.deletedAt,
          deletedCollections: result.deletedCollections,
          deletedCounts: result.deletedCounts,
          retainedCollections: result.retainedCollections,
          anonymizedCounts: result.anonymizedCounts,
          retainedForCompliance:
            'Razorpay payment transaction IDs and GST tax invoice records (if any) are anonymized and retained only as required by applicable tax and accounting laws.',
        });
      } catch (err) {
        if (err instanceof AccountDeletionError) {
          return res.status(err.statusCode).json({
            error: err.message,
            code: err.code,
          });
        }
        console.error('Error executing durable account deletion job:', err);
        return res.status(500).json({
          error: 'Failed to erase all user data. Your deletion job has been recorded and can be retried safely.',
        });
      }
    }
  );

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

function configureProductionStaticRoutes(app: express.Express, distPath = path.join(process.cwd(), 'dist')) {
  const indexHtmlPath = path.join(distPath, 'index.html');
  const indexHtml = fs.existsSync(indexHtmlPath) ? fs.readFileSync(indexHtmlPath, 'utf8') : '';

  // Never expose compiled server bundle or source maps placed in dist/
  app.use((req, res, next) => {
    const normalized = req.path.toLowerCase();
    if (normalized === '/server.cjs' || normalized === '/server.cjs.map' || normalized.endsWith('.map')) {
      return res.status(404).end();
    }
    return next();
  });

  app.use(
    express.static(distPath, {
      index: false,
      setHeaders: (res, filePath) => {
        const normalized = filePath.replace(/\\/g, '/');
        if (normalized.includes('/assets/')) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        } else if (normalized.endsWith('.html')) {
          res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
        } else {
          res.setHeader('Cache-Control', 'public, max-age=3600');
        }
      },
    })
  );

  app.get('*', (req, res) => {
    if (req.path === '/api' || req.path.startsWith('/api/')) {
      return res.status(404).json({ error: 'API route not found' });
    }
    res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
    if (!indexHtml) {
      return res.sendFile(indexHtmlPath);
    }
    const siteUrl = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
    const renderedHtml = injectSeoIntoHtml(indexHtml, req.path, siteUrl);
    return res.type('html').send(renderedHtml);
  });
}

async function startServer() {
  if (process.env.NODE_ENV === 'production') {
    assertValidProductionEnv();
  }

  const app = createApp();
  const parsedPort = Number(process.env.PORT || 3000);
  const PORT = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;

  // Vite development middleware or static production serving
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    configureProductionStaticRoutes(app);
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });

  let shuttingDown = false;
  const shutdown = (signal: string, exitCode = 0) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`Received ${signal}, shutting down gracefully...`);

    const forceTimer = setTimeout(() => {
      console.error('Forced shutdown after 10s timeout.');
      process.exit(1);
    }, 10_000);
    forceTimer.unref();

    server.close(() => {
      clearTimeout(forceTimer);
      process.exit(exitCode);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM', 0));
  process.on('SIGINT', () => shutdown('SIGINT', 0));
  process.on('unhandledRejection', (reason) => {
    console.error('[process] Unhandled promise rejection:', {
      error: reason instanceof Error ? reason.message : String(reason),
    });
  });
  process.on('uncaughtException', (err) => {
    console.error('[process] Uncaught exception:', {
      error: err instanceof Error ? err.message : String(err),
    });
    shutdown('uncaughtException', 1);
  });

  return { app, server };
}

// Start server if run directly
if (process.env.NODE_ENV !== 'test') {
  startServer().catch(err => {
    console.error('Fatal server startup failure:', err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}

export { createApp, startServer, configureProductionStaticRoutes };
