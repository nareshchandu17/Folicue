import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import type { Server } from 'http';
import type { AddressInfo } from 'net';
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

  it('sets baseline security headers and omits x-powered-by on /api/health', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('x-frame-options')).toBe('DENY');
    expect(res.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(res.headers.get('x-powered-by')).toBeNull();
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
    expect(pricing.title).toBe('Pricing – Folicue');
    expect(pricing.url).toBe('https://folicue.example.com/pricing');
    expect(pricing.image).toBe('https://folicue.example.com/og-image.png');
  });

  it('injects route-specific tags into index.html for social crawlers', () => {
    const out = injectSeoIntoHtml(sampleHtml, '/diagnose', 'https://folicue.example.com');
    expect(out).toContain('<title>Disease Check – Folicue</title>');
    expect(out).toContain('property="og:title" content="Disease Check – Folicue"');
    expect(out).toContain('property="og:url" content="https://folicue.example.com/diagnose"');
    expect(out).toContain('property="og:image" content="https://folicue.example.com/og-image.png"');
    expect(out).toContain('name="twitter:image" content="https://folicue.example.com/og-image.png"');
    expect(out).toContain('rel="canonical" href="https://folicue.example.com/diagnose"');
  });
});
