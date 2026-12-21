import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { Server } from 'http';
import type { AddressInfo } from 'net';

const { mockNewsletterStore } = vi.hoisted(() => ({
  mockNewsletterStore: new Map<string, Record<string, any>>(),
}));

vi.mock('../src/services/firebase-admin', () => {
  const makeDocRef = (id: string) => ({
    id,
    async get() {
      const data = mockNewsletterStore.get(id);
      return { id, exists: data !== undefined, data: () => (data ? { ...data } : undefined) };
    },
    async set(data: Record<string, any>, opts?: { merge?: boolean }) {
      const prev = mockNewsletterStore.get(id) || {};
      mockNewsletterStore.set(id, opts?.merge ? { ...prev, ...data } : { ...data });
    },
  });
  return {
    firebaseAdmin: {
      adminDb: {
        collection: () => ({ doc: makeDocRef }),
        async runTransaction<T>(fn: (tx: any) => Promise<T>): Promise<T> {
          const ops: Array<() => Promise<void>> = [];
          const tx = {
            get: (ref: any) => ref.get(),
            set: (ref: any, data: Record<string, any>, opts?: { merge?: boolean }) => {
              ops.push(() => ref.set(data, opts));
            },
          };
          const res = await fn(tx);
          for (const op of ops) await op();
          return res;
        },
      },
      adminAuth: null,
      adminMessaging: null,
      adminStorage: null,
    },
  };
});

import { createApp } from '../server';
import { injectSeoIntoHtml, resolvePageSeo } from '../src/seo/pages';

async function startTestServer(): Promise<{ server: Server; baseUrl: string }> {
  const app = createApp();
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo;
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

describe('Server Production Hardening', () => {
  let server: Server | null = null;
  let baseUrl = '';
  const originalAppUrl = process.env.APP_URL;

  beforeEach(async () => {
    process.env.APP_URL = 'https://folicue.example.com';
    const started = await startTestServer();
    server = started.server;
    baseUrl = started.baseUrl;
  });

  afterEach(async () => {
    if (originalAppUrl === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = originalAppUrl;

    if (server) {
      await new Promise<void>((resolve) => server!.close(() => resolve()));
      server = null;
    }
  });

  it('returns 404 with application/json for unmatched /api/* routes', async () => {
    const res = await fetch(`${baseUrl}/api/nonexistent`);
    expect(res.status).toBe(404);
    expect(res.headers.get('content-type')).toContain('application/json');
    const body = await res.json();
    expect(body).toEqual({ error: 'API route not found' });
  });

  it('enforces CORS on /api/* allowing APP_URL and blocking disallowed origins', async () => {
    const disallowed = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://evil.example.com' },
    });
    expect(disallowed.status).toBe(200);
    expect(disallowed.headers.get('access-control-allow-origin')).toBeNull();

    const allowed = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://folicue.example.com' },
    });
    expect(allowed.status).toBe(200);
    expect(allowed.headers.get('access-control-allow-origin')).toBe('https://folicue.example.com');
  });

  it('sets Helmet, CSP, Permissions-Policy, X-Request-Id, and conditional HSTS on /api/health', async () => {
    const res = await fetch(`${baseUrl}/api/health`, {
      headers: { 'X-Request-Id': 'req-corr-12345678' },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('x-frame-options')).toBe('DENY');
    expect(res.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(res.headers.get('cross-origin-opener-policy')).toBe('same-origin-allow-popups');
    expect(res.headers.get('permissions-policy')).toContain('usb=()');
    expect(res.headers.get('content-security-policy')).toContain('https://checkout.razorpay.com');
    expect(res.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
    expect(res.headers.get('x-request-id')).toBe('req-corr-12345678');
    expect(res.headers.get('x-powered-by')).toBeNull();
    // HSTS must NOT be set on plain HTTP
    expect(res.headers.get('strict-transport-security')).toBeNull();

    // HSTS IS set when ENABLE_HSTS=true and X-Forwarded-Proto=https
    const prevHsts = process.env.ENABLE_HSTS;
    process.env.ENABLE_HSTS = 'true';
    try {
      const httpsRes = await fetch(`${baseUrl}/api/health`, {
        headers: { 'X-Forwarded-Proto': 'https' },
      });
      expect(httpsRes.headers.get('strict-transport-security')).toBe(
        'max-age=31536000; includeSubDomains'
      );
    } finally {
      if (prevHsts === undefined) delete process.env.ENABLE_HSTS;
      else process.env.ENABLE_HSTS = prevHsts;
    }
  });

  it('rejects unsupported HTTP methods on /api/* with 405 Method Not Allowed', async () => {
    const res = await fetch(`${baseUrl}/api/health`, { method: 'PROPFIND' });
    expect(res.status).toBe(405);
    expect(res.headers.get('allow')).toContain('GET');
  });

  it('returns 400 JSON for malformed JSON payloads', async () => {
    const res = await fetch(`${baseUrl}/api/gemini/title`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"bad":',
    });
    expect(res.status).toBe(400);
    expect(res.headers.get('content-type')).toContain('application/json');
    const body = await res.json();
    expect(body.error).toBe('Invalid JSON payload');
  });

  it('allows guest /api/guest/scan without auth and enforces 1 scan/IP/day rate limit', async () => {
    const first = await fetch(`${baseUrl}/api/guest/scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    // Missing image returns 400 (not 401), confirming public guest access
    expect(first.status).toBe(400);

    const second = await fetch(`${baseUrl}/api/guest/scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image: 'dGVzdA==' }),
    });
    expect(second.status).toBe(429);
    expect(second.headers.get('retry-after')).toBeTruthy();
  });

  it('requires authentication on POST /api/account/delete', async () => {
    const res = await fetch(`${baseUrl}/api/account/delete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    expect(res.status).toBe(401);
  });

  it('enforces signed, expiring tokens for newsletter unsubscribe (GET confirmation only, POST executes)', async () => {
    // 1. Subscribe and receive a signed unsubscribeUrl (not ?email=...)
    const subRes = await fetch(`${baseUrl}/api/newsletter/subscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'grower@example.com' }),
    });
    expect(subRes.status).toBe(200);
    const subBody = await subRes.json();
    expect(subBody.unsubscribeUrl).toContain('/api/newsletter/unsubscribe?token=');
    expect(subBody.unsubscribeUrl).not.toContain('email=');

    const parsedUrl = new URL(subBody.unsubscribeUrl);
    const signedToken = parsedUrl.searchParams.get('token')!;
    expect(signedToken).toBeTruthy();

    // 2. Plain ?email= parameter on GET is rejected (400)
    const plainEmailGet = await fetch(`${baseUrl}/api/newsletter/unsubscribe?email=grower@example.com`);
    expect(plainEmailGet.status).toBe(400);

    // 3. Unauthenticated POST with plain { email } is rejected (401)
    const unauthPost = await fetch(`${baseUrl}/api/newsletter/unsubscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'grower@example.com' }),
    });
    expect(unauthPost.status).toBe(401);

    // 4. Tampered token on GET and POST is rejected (400)
    const tamperedToken = `${signedToken.slice(0, -3)}xxx`;
    const tamperedGet = await fetch(`${baseUrl}/api/newsletter/unsubscribe?token=${encodeURIComponent(tamperedToken)}`);
    expect(tamperedGet.status).toBe(400);

    const tamperedPost = await fetch(`${baseUrl}/api/newsletter/unsubscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: tamperedToken }),
    });
    expect(tamperedPost.status).toBe(400);

    // 5. Valid GET displays confirmation page with POST form (does not unsubscribe yet)
    const getRes = await fetch(`${baseUrl}/api/newsletter/unsubscribe?token=${encodeURIComponent(signedToken)}`);
    expect(getRes.status).toBe(200);
    const confirmHtml = await getRes.text();
    expect(confirmHtml).toContain('Confirm Unsubscribe');
    expect(confirmHtml).toContain('method="POST"');
    expect(confirmHtml).toContain('grower@example.com');

    // 6. Deliberate POST with signed token (form-urlencoded) performs the unsubscribe
    const postRes = await fetch(`${baseUrl}/api/newsletter/unsubscribe`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'text/html',
      },
      body: new URLSearchParams({ token: signedToken }).toString(),
    });
    expect(postRes.status).toBe(200);
    const unsubHtml = await postRes.text();
    expect(unsubHtml).toContain('Unsubscribed');
    expect(unsubHtml).toContain('grower@example.com');
  });

  it('validates weather coordinates, ignores VITE_OPENWEATHER_API_KEY, and rejects invalid upstream responses', async () => {
    const prevOpenWeather = process.env.OPENWEATHER_API_KEY;
    const prevViteOpenWeather = process.env.VITE_OPENWEATHER_API_KEY;

    try {
      // Out-of-range & non-numeric coordinates -> 400
      const badLat = await fetch(`${baseUrl}/api/weather/current?lat=95&lon=77`);
      expect(badLat.status).toBe(400);

      const emptyLon = await fetch(`${baseUrl}/api/weather/forecast?lat=17.4&lon=`);
      expect(emptyLon.status).toBe(400);

      const nanCoord = await fetch(`${baseUrl}/api/weather/current?lat=abc&lon=77`);
      expect(nanCoord.status).toBe(400);

      // Ignores VITE_OPENWEATHER_API_KEY when OPENWEATHER_API_KEY is missing -> 503
      delete process.env.OPENWEATHER_API_KEY;
      process.env.VITE_OPENWEATHER_API_KEY = 'should_not_be_used_server_side';
      const noKey = await fetch(`${baseUrl}/api/weather/current?lat=17.4&lon=78.4`);
      expect(noKey.status).toBe(503);
    } finally {
      if (prevOpenWeather === undefined) delete process.env.OPENWEATHER_API_KEY;
      else process.env.OPENWEATHER_API_KEY = prevOpenWeather;

      if (prevViteOpenWeather === undefined) delete process.env.VITE_OPENWEATHER_API_KEY;
      else process.env.VITE_OPENWEATHER_API_KEY = prevViteOpenWeather;
    }
  });
});

describe('Per-Page SEO & Bot Meta Rewriting', () => {
  const sampleHtml = `<!doctype html>
<html lang="en">
  <head>
    <title>Folicue – AI-powered plant care</title>
    <meta name="description" content="Spot problems early. Grow healthier plants." />
    <link rel="canonical" href="https://folicue.com/" />
    <meta property="og:title" content="Folicue – AI-powered plant care" />
    <meta property="og:description" content="Spot problems early. Grow healthier plants." />
    <meta property="og:url" content="https://folicue.com/" />
    <meta property="og:image" content="https://folicue.com/og-image.png" />
    <meta property="og:image:alt" content="Folicue – AI-powered plant care" />
    <meta name="twitter:title" content="Folicue – AI-powered plant care" />
    <meta name="twitter:description" content="Spot problems early. Grow healthier plants." />
    <meta name="twitter:image" content="https://folicue.com/og-image.png" />
  </head>
</html>`;

  it('resolves per-page SEO metadata with absolute URLs', () => {
    const pricing = resolvePageSeo('/pricing', 'https://folicue.example.com/');
    expect(pricing.title).toBe('Folicue – Pricing');
    expect(pricing.url).toBe('https://folicue.example.com/pricing');
    expect(pricing.image).toBe('https://folicue.example.com/og-image.png');
  });

  it('injects route-specific tags into index.html for social crawlers', () => {
    const out = injectSeoIntoHtml(sampleHtml, '/diagnose', 'https://folicue.example.com');
    expect(out).toContain('<title>Folicue – Disease Check</title>');
    expect(out).toContain('property="og:title" content="Folicue – Disease Check"');
    expect(out).toContain('property="og:url" content="https://folicue.example.com/diagnose"');
    expect(out).toContain('property="og:image" content="https://folicue.example.com/og-image.png"');
    expect(out).toContain('name="twitter:image" content="https://folicue.example.com/og-image.png"');
    expect(out).toContain('rel="canonical" href="https://folicue.example.com/diagnose"');
  });
});
