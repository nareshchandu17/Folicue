import type express from 'express';

interface RateWindow {
  timestamps: number[];
}

const buckets = new Map<string, RateWindow>();

export function clearRateLimitBuckets() {
  buckets.clear();
}

/**
 * Per-user sliding-window rate limiter middleware.
 * Disabled only when NODE_ENV === 'test' AND DISABLE_RATE_LIMIT === 'true'.
 */
export function rateLimitMutation(options: {
  scope: string;
  maxRequests: number;
  windowMs: number;
}) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (process.env.NODE_ENV === 'test' && process.env.DISABLE_RATE_LIMIT === 'true') {
      return next();
    }

    const uid = req.user?.uid || req.ip || 'anonymous';
    const key = `${options.scope}:${uid}`;
    const now = Date.now();
    const cutoff = now - options.windowMs;

    let entry = buckets.get(key);
    if (!entry) {
      entry = { timestamps: [] };
      buckets.set(key, entry);
    }

    entry.timestamps = entry.timestamps.filter((t) => t > cutoff);

    if (entry.timestamps.length >= options.maxRequests) {
      const oldest = entry.timestamps[0] || now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + options.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        error: `Too many requests. Please wait ${retryAfterSec}s before trying again.`,
      });
    }

    entry.timestamps.push(now);
    return next();
  };
}
