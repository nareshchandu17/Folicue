import crypto from 'node:crypto';

export const NEWSLETTER_UNSUBSCRIBE_PURPOSE = 'newsletter_unsubscribe' as const;
const DEFAULT_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days

// Runtime-generated fallback secret ONLY for non-production (dev/test) when no env secret is set.
// Production strictly requires NEWSLETTER_TOKEN_SECRET.
let ephemeralDevSecret: string | null = null;

export class NewsletterTokenConfigError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string) {
    super(message);
    this.name = 'NewsletterTokenConfigError';
    this.statusCode = 503;
    this.code = 'NEWSLETTER_TOKEN_SECRET_MISSING';
  }
}

function getSigningSecret(): string {
  const configured = process.env.NEWSLETTER_TOKEN_SECRET?.trim();
  if (configured) {
    return configured;
  }

  if (process.env.NODE_ENV === 'production') {
    throw new NewsletterTokenConfigError(
      'NEWSLETTER_TOKEN_SECRET is required in production and cannot use a fallback secret.'
    );
  }

  if (!ephemeralDevSecret) {
    ephemeralDevSecret = crypto.randomBytes(32).toString('hex');
  }
  return ephemeralDevSecret;
}

/**
 * Throws in production if NEWSLETTER_TOKEN_SECRET is missing.
 */
export function assertNewsletterTokenSecretConfigured(): void {
  getSigningSecret();
}

export interface NewsletterUnsubscribePayload {
  sub: string;
  purpose: typeof NEWSLETTER_UNSUBSCRIBE_PURPOSE;
  iat: number;
  exp: number;
}

export interface VerifiedUnsubscribeToken {
  email: string;
  iat: number;
  exp: number;
}

function signEncodedPayload(encodedPayload: string, secret: string): string {
  return crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url');
}

/**
 * Creates a cryptographically signed, expiring unsubscribe token bound to
 * a specific subscriber email and the `newsletter_unsubscribe` purpose.
 */
export function createNewsletterUnsubscribeToken(
  email: string,
  options?: { ttlSeconds?: number; nowSeconds?: number; secret?: string }
): string {
  const normalizedEmail = email.trim().toLowerCase();
  const nowSeconds = options?.nowSeconds ?? Math.floor(Date.now() / 1000);
  const ttlSeconds = options?.ttlSeconds ?? DEFAULT_TTL_SECONDS;
  const secret = options?.secret ?? getSigningSecret();

  const payload: NewsletterUnsubscribePayload = {
    sub: normalizedEmail,
    purpose: NEWSLETTER_UNSUBSCRIBE_PURPOSE,
    iat: nowSeconds,
    exp: nowSeconds + ttlSeconds,
  };

  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = signEncodedPayload(encodedPayload, secret);
  return `${encodedPayload}.${signature}`;
}

/**
 * Verifies a signed newsletter unsubscribe token using timing-safe HMAC
 * comparison, purpose validation, and expiration checks.
 * Returns null if missing, malformed, tampered, wrong-purpose, or expired.
 * Throws NewsletterTokenConfigError if NEWSLETTER_TOKEN_SECRET is missing in production.
 */
export function verifyNewsletterUnsubscribeToken(
  token: string,
  options?: { nowSeconds?: number; secret?: string }
): VerifiedUnsubscribeToken | null {
  if (typeof token !== 'string') return null;
  const trimmed = token.trim();
  if (!trimmed || trimmed.length > 2048) return null;

  const parts = trimmed.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return null;

  const secret = options?.secret ?? getSigningSecret();
  const expectedSig = signEncodedPayload(encodedPayload, secret);

  let providedBuf: Buffer;
  let expectedBuf: Buffer;
  try {
    providedBuf = Buffer.from(providedSig, 'base64url');
    expectedBuf = Buffer.from(expectedSig, 'base64url');
  } catch {
    return null;
  }

  if (providedBuf.length === 0 || providedBuf.length !== expectedBuf.length) {
    return null;
  }
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== 'object') return null;
  const record = parsed as Record<string, unknown>;

  if (record.purpose !== NEWSLETTER_UNSUBSCRIBE_PURPOSE) return null;
  if (typeof record.sub !== 'string') return null;
  const email = record.sub.trim().toLowerCase();
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!email || email.length > 160 || !emailPattern.test(email)) return null;

  if (typeof record.exp !== 'number' || !Number.isFinite(record.exp)) return null;
  if (typeof record.iat !== 'number' || !Number.isFinite(record.iat)) return null;

  const nowSeconds = options?.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (nowSeconds > record.exp) return null;

  return {
    email,
    iat: record.iat,
    exp: record.exp,
  };
}
