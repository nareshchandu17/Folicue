import { firebaseAdmin } from '../services/firebase-admin';

export const REQUIRED_PRODUCTION_ENV_VARS = [
  'APP_URL',
  'GEMINI_API_KEY',
  'FIREBASE_SERVICE_ACCOUNT_BASE64',
  'NEWSLETTER_TOKEN_SECRET',
  'SCHEDULER_SECRET',
  'RAZORPAY_KEY_ID',
  'RAZORPAY_KEY_SECRET',
  'RAZORPAY_WEBHOOK_SECRET',
] as const;

export interface EnvValidationResult {
  ok: boolean;
  missing: string[];
  invalid: string[];
  warnings: string[];
}

/**
 * Validates environment variables without ever printing or returning secret values.
 */
export function validateEnvironmentConfig(
  env: NodeJS.ProcessEnv = process.env,
  options?: { isProduction?: boolean }
): EnvValidationResult {
  const isProduction = options?.isProduction ?? env.NODE_ENV === 'production';
  const missing: string[] = [];
  const invalid: string[] = [];
  const warnings: string[] = [];

  if (env.PORT !== undefined && env.PORT.trim() !== '') {
    const port = Number(env.PORT);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      invalid.push('PORT (must be an integer between 1 and 65535)');
    }
  }

  if (env.APP_URL !== undefined && env.APP_URL.trim() !== '') {
    try {
      const parsed = new URL(env.APP_URL.trim());
      if (isProduction && parsed.protocol !== 'https:') {
        invalid.push('APP_URL (must use https:// in production)');
      } else if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        invalid.push('APP_URL (must use http:// or https://)');
      }
    } catch {
      invalid.push('APP_URL (must be a valid URL)');
    }
  }

  if (isProduction) {
    for (const key of REQUIRED_PRODUCTION_ENV_VARS) {
      if (!env[key] || !env[key]!.trim()) {
        missing.push(key);
      }
    }

    if (
      env.FIREBASE_SERVICE_ACCOUNT_BASE64 &&
      env.FIREBASE_SERVICE_ACCOUNT_BASE64.trim() !== ''
    ) {
      try {
        const decoded = Buffer.from(
          env.FIREBASE_SERVICE_ACCOUNT_BASE64.trim(),
          'base64'
        ).toString('utf8');
        const parsed = JSON.parse(decoded);
        if (!parsed || typeof parsed !== 'object' || !parsed.project_id || !parsed.private_key) {
          invalid.push('FIREBASE_SERVICE_ACCOUNT_BASE64 (invalid service account JSON payload)');
        }
      } catch {
        invalid.push('FIREBASE_SERVICE_ACCOUNT_BASE64 (must be valid base64-encoded JSON)');
      }
    }

    if (!env.OPENWEATHER_API_KEY?.trim()) {
      warnings.push('OPENWEATHER_API_KEY is not set; weather endpoints will be unavailable.');
    }
    if (
      !(env.UPSTASH_REDIS_REST_URL?.trim() && env.UPSTASH_REDIS_REST_TOKEN?.trim()) &&
      !(env.REDIS_REST_URL?.trim() && env.REDIS_REST_TOKEN?.trim())
    ) {
      warnings.push(
        'Shared Redis REST credentials are not set; rate limiting will rely on Firestore.'
      );
    }
  }

  return {
    ok: missing.length === 0 && invalid.length === 0,
    missing,
    invalid,
    warnings,
  };
}

/**
 * Throws a clear startup error in production when required configuration is missing or invalid.
 */
export function assertValidProductionEnv(env: NodeJS.ProcessEnv = process.env): EnvValidationResult {
  const result = validateEnvironmentConfig(env, { isProduction: true });
  for (const warning of result.warnings) {
    console.warn(`[env] Warning: ${warning}`);
  }
  if (!result.ok) {
    const details: string[] = [];
    if (result.missing.length > 0) {
      details.push(`Missing required variables: ${result.missing.join(', ')}`);
    }
    if (result.invalid.length > 0) {
      details.push(`Invalid variables: ${result.invalid.join(', ')}`);
    }
    throw new Error(`Invalid production environment configuration. ${details.join(' | ')}`);
  }
  return result;
}

export interface ReadinessStatus {
  ready: boolean;
  checks: {
    firestore: 'ok' | 'unavailable';
    geminiConfigured: boolean;
    paymentsConfigured: boolean;
    schedulerConfigured: boolean;
    newsletterSecretConfigured: boolean;
    redisConfigured: boolean;
  };
}

/**
 * Computes dependency readiness without exposing secrets or internal infrastructure details.
 */
export function getReadinessStatus(env: NodeJS.ProcessEnv = process.env): ReadinessStatus {
  const firestoreReady = Boolean(firebaseAdmin?.adminDb);
  const redisConfigured = Boolean(
    (env.UPSTASH_REDIS_REST_URL?.trim() && env.UPSTASH_REDIS_REST_TOKEN?.trim()) ||
      (env.REDIS_REST_URL?.trim() && env.REDIS_REST_TOKEN?.trim())
  );

  return {
    ready: firestoreReady,
    checks: {
      firestore: firestoreReady ? 'ok' : 'unavailable',
      geminiConfigured: Boolean(env.GEMINI_API_KEY?.trim()),
      paymentsConfigured: Boolean(
        (env.RAZORPAY_KEY_ID?.trim() || env.VITE_RAZORPAY_KEY_ID?.trim()) &&
          env.RAZORPAY_KEY_SECRET?.trim() &&
          env.RAZORPAY_WEBHOOK_SECRET?.trim()
      ),
      schedulerConfigured: Boolean(env.SCHEDULER_SECRET?.trim()),
      newsletterSecretConfigured: Boolean(env.NEWSLETTER_TOKEN_SECRET?.trim()),
      redisConfigured,
    },
  };
}
