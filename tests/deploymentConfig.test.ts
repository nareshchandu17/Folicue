import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

process.env.NODE_ENV = 'test';

import {
  assertValidProductionEnv,
  validateEnvironmentConfig,
} from '../src/server/envValidation';
import { configureProductionStaticRoutes, createApp } from '../server';

function makeValidServiceAccountBase64(): string {
  return Buffer.from(
    JSON.stringify({
      type: 'service_account',
      project_id: 'folicue-prod-test',
      private_key: '-----BEGIN TEST KEY-----\nabc\n-----END TEST KEY-----',
      client_email: 'test@folicue-prod-test.iam.gserviceaccount.com',
    }),
    'utf8'
  ).toString('base64');
}

function makeValidProdEnv(): NodeJS.ProcessEnv {
  return {
    NODE_ENV: 'production',
    PORT: '3000',
    APP_URL: 'https://folicue.example.com',
    GEMINI_API_KEY: 'test-gemini-placeholder',
    FIREBASE_SERVICE_ACCOUNT_BASE64: makeValidServiceAccountBase64(),
    NEWSLETTER_TOKEN_SECRET: 'test-newsletter-placeholder-32bytes',
    SCHEDULER_SECRET: 'test-scheduler-placeholder-32bytes',
    RAZORPAY_KEY_ID: 'rzp_test_placeholder',
    RAZORPAY_KEY_SECRET: 'rzp_secret_placeholder',
    RAZORPAY_WEBHOOK_SECRET: 'rzp_webhook_placeholder',
  };
}

describe('Category 4 — Deployment & Production Configuration', () => {
  const serversToClose: http.Server[] = [];

  afterEach(async () => {
    while (serversToClose.length > 0) {
      const s = serversToClose.pop()!;
      await new Promise<void>((resolve) => s.close(() => resolve()));
    }
    vi.restoreAllMocks();
  });

  async function startTestServer(app: ReturnType<typeof createApp>): Promise<string> {
    return new Promise((resolve) => {
      const server = app.listen(0, '127.0.0.1', () => {
        serversToClose.push(server);
        const addr = server.address() as { port: number };
        resolve(`http://127.0.0.1:${addr.port}`);
      });
    });
  }

  describe('1. Environment validation', () => {
    it('accepts a complete, valid production environment configuration', () => {
      const res = validateEnvironmentConfig(makeValidProdEnv(), { isProduction: true });
      expect(res.ok).toBe(true);
      expect(res.missing).toEqual([]);
      expect(res.invalid).toEqual([]);
      expect(() => assertValidProductionEnv(makeValidProdEnv())).not.toThrow();
    });

    it('fails clearly with missing variable names and never leaks secret values', () => {
      const env = makeValidProdEnv();
      delete env.GEMINI_API_KEY;
      delete env.NEWSLETTER_TOKEN_SECRET;
      delete env.SCHEDULER_SECRET;

      let caught: Error | null = null;
      try {
        assertValidProductionEnv(env);
      } catch (err) {
        caught = err as Error;
      }

      expect(caught).not.toBeNull();
      expect(caught!.message).toContain('GEMINI_API_KEY');
      expect(caught!.message).toContain('NEWSLETTER_TOKEN_SECRET');
      expect(caught!.message).toContain('SCHEDULER_SECRET');
      expect(caught!.message).not.toContain('rzp_secret_placeholder');
    });

    it('rejects invalid PORT, non-HTTPS production APP_URL, and malformed service account JSON', () => {
      const env = makeValidProdEnv();
      env.PORT = '99999';
      env.APP_URL = 'http://folicue.example.com';
      env.FIREBASE_SERVICE_ACCOUNT_BASE64 = 'not-valid-base64-json!!!';

      const res = validateEnvironmentConfig(env, { isProduction: true });
      expect(res.ok).toBe(false);
      expect(res.invalid.some((i) => i.startsWith('PORT'))).toBe(true);
      expect(res.invalid.some((i) => i.startsWith('APP_URL'))).toBe(true);
      expect(res.invalid.some((i) => i.startsWith('FIREBASE_SERVICE_ACCOUNT_BASE64'))).toBe(true);
    });
  });

  describe('2. Health, readiness, SPA routing, and static asset hardening', () => {
    it('serves /api/health (liveness) and /api/ready (readiness) without leaking secrets', async () => {
      const app = createApp();
      const baseUrl = await startTestServer(app);

      const healthRes = await fetch(`${baseUrl}/api/health`);
      expect(healthRes.status).toBe(200);
      const healthBody = await healthRes.json();
      expect(healthBody.status).toBe('ok');
      expect(typeof healthBody.timestamp).toBe('string');

      const readyRes = await fetch(`${baseUrl}/api/ready`);
      expect([200, 503]).toContain(readyRes.status);
      const readyText = await readyRes.text();
      const readyBody = JSON.parse(readyText);
      expect(['ready', 'not_ready']).toContain(readyBody.status);
      expect(readyBody.checks).toHaveProperty('firestore');
      expect(readyBody.checks).toHaveProperty('schedulerConfigured');
      expect(readyText).not.toContain('private_key');
    });

    it('blocks /server.cjs and *.map, caches /assets/* immutably, serves SPA deep links, and returns 404 for unknown /api/*', async () => {
      const tmpDist = fs.mkdtempSync(path.join(os.tmpdir(), 'folicue-dist-test-'));
      try {
        fs.mkdirSync(path.join(tmpDist, 'assets'), { recursive: true });
        fs.writeFileSync(
          path.join(tmpDist, 'index.html'),
          '<!doctype html><html><head><title>Folicue</title></head><body><div id="root"></div></body></html>'
        );
        fs.writeFileSync(path.join(tmpDist, 'assets', 'app-abc123.js'), 'console.log("ok");');
        fs.writeFileSync(path.join(tmpDist, 'server.cjs'), 'SECRET_SERVER_CODE');
        fs.writeFileSync(path.join(tmpDist, 'server.cjs.map'), '{"sources":[]}');

        const app = createApp();
        configureProductionStaticRoutes(app, tmpDist);
        const baseUrl = await startTestServer(app);

        // Server bundle and source maps must NEVER be served publicly
        expect((await fetch(`${baseUrl}/server.cjs`)).status).toBe(404);
        expect((await fetch(`${baseUrl}/server.cjs.map`)).status).toBe(404);
        expect((await fetch(`${baseUrl}/assets/app-abc123.js.map`)).status).toBe(404);

        // Hashed static asset gets immutable long cache
        const assetRes = await fetch(`${baseUrl}/assets/app-abc123.js`);
        expect(assetRes.status).toBe(200);
        expect(assetRes.headers.get('cache-control')).toContain('immutable');

        // SPA deep-link refresh returns index.html with no-cache/revalidate
        const spaRes = await fetch(`${baseUrl}/diagnose`);
        expect(spaRes.status).toBe(200);
        expect(spaRes.headers.get('content-type')).toContain('text/html');
        expect(spaRes.headers.get('cache-control')).toContain('must-revalidate');
        expect(await spaRes.text()).toContain('<div id="root"></div>');

        // Unknown API routes return JSON 404, never index.html
        const api404Res = await fetch(`${baseUrl}/api/does-not-exist`);
        expect(api404Res.status).toBe(404);
        expect(api404Res.headers.get('content-type')).toContain('application/json');
        expect((await api404Res.json()).error).toBe('API route not found');
      } finally {
        fs.rmSync(tmpDist, { recursive: true, force: true });
      }
    });

    it('enforces production CORS allowlist on /api/*', async () => {
      const origEnv = process.env.NODE_ENV;
      const origAppUrl = process.env.APP_URL;
      process.env.NODE_ENV = 'production';
      process.env.APP_URL = 'https://folicue.example.com';

      try {
        const app = createApp();
        const baseUrl = await startTestServer(app);

        const allowed = await fetch(`${baseUrl}/api/health`, {
          headers: { Origin: 'https://folicue.example.com' },
        });
        expect(allowed.headers.get('access-control-allow-origin')).toBe(
          'https://folicue.example.com'
        );

        const blocked = await fetch(`${baseUrl}/api/health`, {
          headers: { Origin: 'https://evil.example.com' },
        });
        expect(blocked.headers.get('access-control-allow-origin')).toBeNull();
      } finally {
        process.env.NODE_ENV = origEnv;
        if (origAppUrl === undefined) delete process.env.APP_URL;
        else process.env.APP_URL = origAppUrl;
      }
    });
  });

  describe('3. Frontend bundle secret-leak check', () => {
    it('contains no server-only secret identifiers or private key headers in dist/assets/*', () => {
      const assetsDir = path.join(process.cwd(), 'dist', 'assets');
      if (!fs.existsSync(assetsDir)) {
        return;
      }
      const forbiddenPatterns = [
        'FIREBASE_SERVICE_ACCOUNT_BASE64',
        'RAZORPAY_KEY_SECRET',
        'RAZORPAY_WEBHOOK_SECRET',
        'NEWSLETTER_TOKEN_SECRET',
        'SCHEDULER_SECRET',
        'GEMINI_API_KEY',
        'BEGIN PRIVATE KEY',
      ];
      const files = fs.readdirSync(assetsDir).filter((f) => f.endsWith('.js'));
      for (const file of files) {
        const content = fs.readFileSync(path.join(assetsDir, file), 'utf8');
        for (const pattern of forbiddenPatterns) {
          expect(content, `Secret marker "${pattern}" leaked into ${file}`).not.toContain(pattern);
        }
      }
    });
  });
});
