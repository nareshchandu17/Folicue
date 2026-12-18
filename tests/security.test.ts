import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { Server } from 'http';
import type { AddressInfo } from 'net';
import { clearRateLimitBuckets } from '../src/server/rateLimiter';
import { firebaseAdmin } from '../src/services/firebase-admin';

vi.mock('../src/services/firebase-admin', () => ({
  firebaseAdmin: {
    adminAuth: null as any,
    adminDb: null as any,
    adminMessaging: null as any,
  },
}));

// Mock Gemini service so rate-limit tests never call external APIs
vi.mock('../src/server/geminiService', () => ({
  serverAnalyzePlantImage: vi.fn(async () => ({ name: 'Monstera', healthScore: 95 })),
  serverDiagnosePlantDisease: vi.fn(async () => ({ isHealthy: true, healthScore: 95 })),
  serverGenerateSpeech: vi.fn(async () => 'base64audio'),
  serverTranscribeAudio: vi.fn(async () => 'Monstera'),
  serverGenerateThreadTitle: vi.fn(async () => 'Plant Chat'),
  serverChatWithGardeningExpertStream: vi.fn(async function* () {
    yield { text: 'Water when top 2 inches are dry.' };
  }),
}));

import { createApp } from '../server';

async function startTestServer(): Promise<{ server: Server; baseUrl: string }> {
  const app = createApp();
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo;
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

describe('Phase 1 P0 Security Hardening', () => {
  let server: Server | null = null;
  let baseUrl = '';
  const originalAdminAuth = firebaseAdmin?.adminAuth ?? null;
  const originalTestBypass = process.env.ALLOW_TEST_AUTH_BYPASS;
  const originalInsecureDev = process.env.ALLOW_INSECURE_DEV_AUTH;

  beforeEach(async () => {
    clearRateLimitBuckets();
    delete process.env.ALLOW_TEST_AUTH_BYPASS;
    delete process.env.ALLOW_INSECURE_DEV_AUTH;
    if (firebaseAdmin) {
      firebaseAdmin.adminAuth = null;
    }
    const started = await startTestServer();
    server = started.server;
    baseUrl = started.baseUrl;
  });

  afterEach(async () => {
    if (firebaseAdmin) {
      firebaseAdmin.adminAuth = originalAdminAuth;
    }
    if (originalTestBypass === undefined) delete process.env.ALLOW_TEST_AUTH_BYPASS;
    else process.env.ALLOW_TEST_AUTH_BYPASS = originalTestBypass;
    if (originalInsecureDev === undefined) delete process.env.ALLOW_INSECURE_DEV_AUTH;
    else process.env.ALLOW_INSECURE_DEV_AUTH = originalInsecureDev;

    if (server) {
      await new Promise<void>((resolve) => server!.close(() => resolve()));
      server = null;
    }
  });

  it('returns 401 when Authorization header is missing on protected routes', async () => {
    const res = await fetch(`${baseUrl}/api/subscription/status`);
    expect(res.status).toBe(401);
  });

  it('rejects unauthenticated POST to /api/gemini/analyze, /api/gemini/diagnose, and /api/gemini/chat with 401', async () => {
    for (const endpoint of ['/api/gemini/analyze', '/api/gemini/diagnose', '/api/gemini/chat']) {
      const res = await fetch(`${baseUrl}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: 'data:image/png;base64,abc', message: 'hello' }),
      });
      expect(res.status).toBe(401);
    }
  });

  it('fails closed with 503 when Firebase Admin Auth is unavailable (even if ALLOW_INSECURE_DEV_AUTH=true)', async () => {
    process.env.ALLOW_INSECURE_DEV_AUTH = 'true';
    if (firebaseAdmin) {
      firebaseAdmin.adminAuth = null;
    }

    const res = await fetch(`${baseUrl}/api/gemini/analyze`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer dev_12345678',
      },
      body: JSON.stringify({ image: 'data:image/png;base64,abc' }),
    });

    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.error).toMatch(/unavailable/i);
  });

  it('rejects fake Bearer tokens (dev_12345678 and unsigned JWT) with 401 when Admin Auth verifies tokens', async () => {
    firebaseAdmin.adminAuth = {
      verifyIdToken: vi.fn(async () => {
        throw new Error('Firebase ID token has invalid signature');
      }),
    } as any;

    const fakeUnsignedJwt =
      'eyJhbGciOiJub25lIn0.eyJ1aWQiOiJmYWtlIiwiZW1haWwiOiJmYWtlQGV4YW1wbGUuY29tIn0.';

    for (const badToken of ['dev_12345678', fakeUnsignedJwt]) {
      const res = await fetch(`${baseUrl}/api/gemini/analyze`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${badToken}`,
        },
        body: JSON.stringify({ image: 'data:image/png;base64,abc' }),
      });
      expect(res.status).toBe(401);
    }
  });

  it('enforces per-user rate limiting on /api/gemini/* and returns 429 with Retry-After header', async () => {
    firebaseAdmin.adminAuth = {
      verifyIdToken: vi.fn(async () => ({
        uid: 'rate-limit-user-1',
        email: 'user1@folicue.ai',
        email_verified: true,
      })),
    } as any;

    // Default limit is 20/min; send 20 requests, then 21st must return 429
    for (let i = 0; i < 20; i++) {
      const res = await fetch(`${baseUrl}/api/gemini/title`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer valid-mock-token',
        },
        body: JSON.stringify({ message: 'Monstera care' }),
      });
      expect(res.status).toBe(200);
    }

    const throttled = await fetch(`${baseUrl}/api/gemini/title`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer valid-mock-token',
      },
      body: JSON.stringify({ message: 'Monstera care' }),
    });

    expect(throttled.status).toBe(429);
    expect(Number(throttled.headers.get('retry-after'))).toBeGreaterThanOrEqual(1);
  });

  it('enforces 5-scan monthly quota server-side on /api/gemini/analyze for free users', async () => {
    const { clearServerScanQuotas, consumeUserScanQuota } = await import('../src/server/scanQuotaService');
    clearServerScanQuotas();

    firebaseAdmin.adminAuth = {
      verifyIdToken: vi.fn(async () => ({
        uid: 'free-quota-user-1',
        email: 'free@folicue.ai',
        email_verified: true,
      })),
    } as any;

    for (let i = 0; i < 5; i++) {
      await consumeUserScanQuota('free-quota-user-1');
    }

    const blocked = await fetch(`${baseUrl}/api/gemini/analyze`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer valid-mock-token',
      },
      body: JSON.stringify({ image: 'data:image/png;base64,abc' }),
    });

    expect(blocked.status).toBe(429);
    const body = await blocked.json();
    expect(body.code).toBe('SCAN_QUOTA_EXCEEDED');
    expect(body.limit).toBe(5);
    expect(body.used).toBe(5);
  });
});
