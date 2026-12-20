import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Server } from 'node:http';

vi.mock('../src/services/firebase-admin', () => ({
  firebaseAdmin: {
    adminAuth: null as any,
    adminDb: null as any,
    adminMessaging: null as any,
  },
}));

import { createApp } from '../server';
import { firebaseAdmin } from '../src/services/firebase-admin';
import { clearRateLimitBuckets } from '../src/server/rateLimiter';
import { clearServerScanQuotas } from '../src/server/scanQuotaService';

describe('Release-Blocking HTTP Security Test Cases', () => {
  let server: Server;
  let baseUrl: string;
  const originalAdminAuth = firebaseAdmin?.adminAuth;

  beforeAll(async () => {
    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr !== 'string') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  afterAll(async () => {
    if (firebaseAdmin) {
      (firebaseAdmin as any).adminAuth = originalAdminAuth;
    }
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  beforeEach(() => {
    clearRateLimitBuckets();
    clearServerScanQuotas();
  });

  function mockAuth(decoded: Record<string, unknown>) {
    if (!firebaseAdmin) return;
    (firebaseAdmin as any).adminAuth = {
      verifyIdToken: vi.fn(async () => decoded),
    };
  }

  it('403 when an unverified user attempts to create a community post', async () => {
    mockAuth({
      uid: 'unverified_user_1',
      email: 'unverified@folicue.ai',
      email_verified: false,
      iat: Math.floor(Date.now() / 1000),
      auth_time: Math.floor(Date.now() / 1000),
    });

    const res = await fetch(`${baseUrl}/api/community/posts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer valid-mock-token',
      },
      body: JSON.stringify({
        title: 'Unverified Post',
        content: 'Trying to post without verifying email address.',
        category: 'question',
      }),
    });

    expect(res.status).toBe(403);
  });

  it('413 when image or audio payload exceeds route limits', async () => {
    mockAuth({
      uid: 'verified_user_1',
      email: 'verified@folicue.ai',
      email_verified: true,
      iat: Math.floor(Date.now() / 1000),
      auth_time: Math.floor(Date.now() / 1000),
    });

    const hugeBase64 = 'A'.repeat(7_500_000);
    const res = await fetch(`${baseUrl}/api/gemini/analyze`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer valid-mock-token',
      },
      body: JSON.stringify({ image: hugeBase64 }),
    });

    expect(res.status).toBe(413);
  });

  it('400 when image has invalid Base64 or non-image bytes', async () => {
    mockAuth({
      uid: 'verified_user_2',
      email: 'verified2@folicue.ai',
      email_verified: true,
      iat: Math.floor(Date.now() / 1000),
      auth_time: Math.floor(Date.now() / 1000),
    });

    const badBase64 = await fetch(`${baseUrl}/api/gemini/analyze`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer valid-mock-token',
      },
      body: JSON.stringify({ image: '!!!not-base64!!!' }),
    });
    expect(badBase64.status).toBe(400);

    const nonImage = await fetch(`${baseUrl}/api/gemini/diagnose`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer valid-mock-token',
      },
      body: JSON.stringify({ image: Buffer.from('hello world text').toString('base64') }),
    });
    expect(nonImage.status).toBe(400);
  });

  it('400 when audio upload uses an unsupported MIME type', async () => {
    mockAuth({
      uid: 'verified_user_3',
      email: 'verified3@folicue.ai',
      email_verified: true,
      iat: Math.floor(Date.now() / 1000),
      auth_time: Math.floor(Date.now() / 1000),
    });

    const res = await fetch(`${baseUrl}/api/gemini/transcribe`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer valid-mock-token',
      },
      body: JSON.stringify({
        audio: Buffer.alloc(64, 0x1a).toString('base64'),
        mimeType: 'text/html',
      }),
    });

    expect(res.status).toBe(400);
  });

  it('401 RECENT_AUTH_REQUIRED when user deletes account with a stale session', async () => {
    const staleAuthTimeSec = Math.floor((Date.now() - 15 * 60 * 1000) / 1000);
    mockAuth({
      uid: 'stale_session_user',
      email: 'stale@folicue.ai',
      email_verified: true,
      iat: staleAuthTimeSec,
      auth_time: staleAuthTimeSec,
    });

    const res = await fetch(`${baseUrl}/api/account/delete`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer valid-mock-token',
      },
      body: JSON.stringify({ confirmation: 'DELETE' }),
    });

    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.code).toBe('RECENT_AUTH_REQUIRED');
  });

  it('503 RATE_LIMITER_UNAVAILABLE on Gemini AI scan & diagnosis endpoints when shared rate limiting fails', async () => {
    mockAuth({
      uid: 'verified_user_rate_503',
      email: 'verified503@folicue.ai',
      email_verified: true,
      iat: Math.floor(Date.now() / 1000),
      auth_time: Math.floor(Date.now() / 1000),
    });

    const prevUrl = process.env.UPSTASH_REDIS_REST_URL;
    const prevToken = process.env.UPSTASH_REDIS_REST_TOKEN;
    const prevForce = process.env.FORCE_SHARED_RATE_LIMIT;
    const origFetch = globalThis.fetch;

    process.env.UPSTASH_REDIS_REST_URL = 'https://redis.example.upstash.io';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'test_token';
    process.env.FORCE_SHARED_RATE_LIMIT = 'true';

    // Simulate Redis REST outage only for Redis URL while letting local server fetch through
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const urlStr = typeof input === 'string' ? input : input.toString();
      if (urlStr.startsWith('https://redis.example.upstash.io')) {
        throw new Error('Redis connection failed');
      }
      return origFetch(input, init);
    }) as typeof fetch;

    try {
      const analyzeRes = await fetch(`${baseUrl}/api/gemini/analyze`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer valid-mock-token',
        },
        body: JSON.stringify({ image: 'dGVzdA==' }),
      });
      expect(analyzeRes.status).toBe(503);
      const analyzeBody = await analyzeRes.json();
      expect(analyzeBody.code).toBe('RATE_LIMITER_UNAVAILABLE');

      const diagnoseRes = await fetch(`${baseUrl}/api/gemini/diagnose`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer valid-mock-token',
        },
        body: JSON.stringify({ image: 'dGVzdA==' }),
      });
      expect(diagnoseRes.status).toBe(503);
      const diagnoseBody = await diagnoseRes.json();
      expect(diagnoseBody.code).toBe('RATE_LIMITER_UNAVAILABLE');
    } finally {
      globalThis.fetch = origFetch;
      if (prevUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
      else process.env.UPSTASH_REDIS_REST_URL = prevUrl;
      if (prevToken === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
      else process.env.UPSTASH_REDIS_REST_TOKEN = prevToken;
      if (prevForce === undefined) delete process.env.FORCE_SHARED_RATE_LIMIT;
      else process.env.FORCE_SHARED_RATE_LIMIT = prevForce;
    }
  });
});
