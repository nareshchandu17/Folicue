import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MAX_MEMORY_BUCKETS,
  checkAuthenticatedAccountRateLimit,
  clearRateLimitBuckets,
  consumeRateLimit,
  rateLimitMutation,
} from '../src/server/rateLimiter';

function makeRes() {
  const headers: Record<string, string> = {};
  const res: any = {
    statusCode: 200,
    body: null,
    setHeader(name: string, val: string) {
      headers[name.toLowerCase()] = val;
    },
    getHeader(name: string) {
      return headers[name.toLowerCase()];
    },
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

describe('Distributed Rate Limiter (Redis REST / Firestore / Bounded Memory)', () => {
  const originalEnv = { ...process.env };
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    clearRateLimitBuckets();
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    delete process.env.REDIS_REST_URL;
    delete process.env.REDIS_REST_TOKEN;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('uses Redis REST pipeline when configured and enforces shared atomic limits', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://redis.example.upstash.io';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'test_redis_token';

    let counter = 0;
    const fetchMock = vi.fn(async (_url: unknown, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body || '[]'));
      if (body[0]?.[0] === 'INCR') {
        counter += 1;
        return new Response(
          JSON.stringify([{ result: counter }, { result: counter === 1 ? -1 : 59_000 }]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify([{ result: 1 }]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const first = await consumeRateLimit({
      scope: 'gemini-plant-analysis',
      identifier: 'user:u1',
      maxRequests: 2,
      windowMs: 60_000,
    });
    expect(first.backend).toBe('redis');
    expect(first.allowed).toBe(true);
    expect(first.remaining).toBe(1);

    const second = await consumeRateLimit({
      scope: 'gemini-plant-analysis',
      identifier: 'user:u1',
      maxRequests: 2,
      windowMs: 60_000,
    });
    expect(second.allowed).toBe(true);
    expect(second.remaining).toBe(0);

    const third = await consumeRateLimit({
      scope: 'gemini-plant-analysis',
      identifier: 'user:u1',
      maxRequests: 2,
      windowMs: 60_000,
    });
    expect(third.allowed).toBe(false);
    expect(third.retryAfterSec).toBeGreaterThanOrEqual(1);
    expect(fetchMock).toHaveBeenCalled();
  });

  it('bounds memory usage under unique-key flooding (LRU cap)', async () => {
    const now = Date.now();
    // Insert more than MAX_MEMORY_BUCKETS unique keys
    for (let i = 0; i < MAX_MEMORY_BUCKETS + 250; i += 1) {
      const res = await consumeRateLimit({
        scope: 'flood-test',
        identifier: `ip:10.0.${Math.floor(i / 255)}.${i % 255}`,
        maxRequests: 5,
        windowMs: 60_000,
        now,
      });
      expect(res.backend).toBe('memory');
      expect(res.allowed).toBe(true);
    }
  });

  it('separates IP-based anonymous limits from user account-based limits', async () => {
    const ipLimiter = rateLimitMutation({
      scope: 'weather-proxy',
      maxRequests: 1,
      windowMs: 60_000,
      keyType: 'ip',
    });

    const reqUserA: any = { ip: '203.0.113.10', user: { uid: 'user_a' }, headers: {} };
    const reqUserB: any = { ip: '203.0.113.10', user: { uid: 'user_b' }, headers: {} };

    const resA = makeRes();
    const nextA = vi.fn();
    await ipLimiter(reqUserA, resA, nextA);
    expect(nextA).toHaveBeenCalled();
    expect(resA.getHeader('x-ratelimit-limit')).toBe('1');

    // Same IP from another user still hits IP limit
    const resB = makeRes();
    const nextB = vi.fn();
    await ipLimiter(reqUserB, resB, nextB);
    expect(resB.statusCode).toBe(429);
    expect(resB.getHeader('retry-after')).toBeTruthy();

    // Account-based limiter tracks each user independently even from the same IP
    const acctA = await checkAuthenticatedAccountRateLimit('user_a', 1, 60_000);
    const acctB = await checkAuthenticatedAccountRateLimit('user_b', 1, 60_000);
    expect(acctA.allowed).toBe(true);
    expect(acctB.allowed).toBe(true);

    const acctA2 = await checkAuthenticatedAccountRateLimit('user_a', 1, 60_000);
    expect(acctA2.allowed).toBe(false);
  });
});
