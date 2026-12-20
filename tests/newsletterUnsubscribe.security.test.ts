import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  createNewsletterUnsubscribeToken,
  verifyNewsletterUnsubscribeToken,
} from '../src/server/newsletterToken';

describe('SEC-05 — Signed Expiring Newsletter Unsubscribe Tokens', () => {
  const secret = 'test-newsletter-hmac-secret-32-bytes';

  it('creates and verifies a valid token with normalized email and purpose', () => {
    const now = 1_700_000_000;
    const token = createNewsletterUnsubscribeToken('  Grower@Example.com ', {
      nowSeconds: now,
      ttlSeconds: 3600,
      secret,
    });

    const verified = verifyNewsletterUnsubscribeToken(token, {
      nowSeconds: now + 60,
      secret,
    });

    expect(verified).toEqual({
      email: 'grower@example.com',
      iat: now,
      exp: now + 3600,
    });
  });

  it('rejects an expired token', () => {
    const now = 1_700_000_000;
    const token = createNewsletterUnsubscribeToken('grower@example.com', {
      nowSeconds: now,
      ttlSeconds: 60,
      secret,
    });

    const verified = verifyNewsletterUnsubscribeToken(token, {
      nowSeconds: now + 61,
      secret,
    });

    expect(verified).toBeNull();
  });

  it('rejects a token signed with a different secret or tampered signature', () => {
    const now = 1_700_000_000;
    const token = createNewsletterUnsubscribeToken('grower@example.com', {
      nowSeconds: now,
      ttlSeconds: 3600,
      secret,
    });

    expect(
      verifyNewsletterUnsubscribeToken(token, {
        nowSeconds: now,
        secret: 'wrong-secret',
      })
    ).toBeNull();

    const tampered = `${token.slice(0, -1)}${token.endsWith('a') ? 'b' : 'a'}`;
    expect(
      verifyNewsletterUnsubscribeToken(tampered, {
        nowSeconds: now,
        secret,
      })
    ).toBeNull();
  });

  it('rejects a token with a wrong purpose claim even if validly signed', () => {
    const now = 1_700_000_000;
    const payload = Buffer.from(
      JSON.stringify({
        sub: 'grower@example.com',
        purpose: 'password_reset',
        iat: now,
        exp: now + 3600,
      }),
      'utf8'
    ).toString('base64url');
    const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');

    expect(
      verifyNewsletterUnsubscribeToken(`${payload}.${sig}`, {
        nowSeconds: now,
        secret,
      })
    ).toBeNull();
  });
});
