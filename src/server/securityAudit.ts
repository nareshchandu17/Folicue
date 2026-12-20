import crypto from 'node:crypto';
import type express from 'express';

export type SecurityEventSeverity = 'info' | 'warn' | 'error';

export interface SecurityAuditEvent {
  event: string;
  severity?: SecurityEventSeverity;
  requestId?: string;
  uid?: string;
  ip?: string;
  method?: string;
  path?: string;
  statusCode?: number;
  detail?: string;
}

/**
 * Emits single-line structured JSON security/audit logs without leaking secrets.
 */
export function logSecurityEvent(entry: SecurityAuditEvent): void {
  const payload = {
    timestamp: new Date().toISOString(),
    type: 'security_audit',
    severity: entry.severity ?? 'info',
    event: entry.event,
    ...(entry.requestId ? { requestId: entry.requestId } : {}),
    ...(entry.uid ? { uid: entry.uid } : {}),
    ...(entry.ip ? { ip: entry.ip } : {}),
    ...(entry.method ? { method: entry.method } : {}),
    ...(entry.path ? { path: entry.path } : {}),
    ...(entry.statusCode !== undefined ? { statusCode: entry.statusCode } : {}),
    ...(entry.detail ? { detail: entry.detail } : {}),
  };

  const line = JSON.stringify(payload);
  if (payload.severity === 'error') {
    console.error(line);
  } else if (payload.severity === 'warn') {
    console.warn(line);
  } else if (process.env.NODE_ENV !== 'test') {
    console.info(line);
  }
}

/**
 * Assigns a correlation ID (`req.requestId` + `X-Request-Id` header) to every request.
 */
export function requestCorrelationMiddleware(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const incoming = req.headers['x-request-id'];
  const sanitizedIncoming =
    typeof incoming === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(incoming.trim())
      ? incoming.trim()
      : null;

  const requestId = sanitizedIncoming || crypto.randomUUID();
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
}

/**
 * Permissions-Policy allowing only features Folicue uses on `'self'`
 * (camera for leaf scan, microphone for voice chat, geolocation for weather, payment for Razorpay)
 * while disabling unused hardware/sensor APIs.
 */
export const PERMISSIONS_POLICY_HEADER =
  'camera=(self), microphone=(self), geolocation=(self), payment=(self), usb=(), bluetooth=(), magnetometer=(), gyroscope=(), accelerometer=()';

/**
 * Builds a Content Security Policy compatible with Firebase Auth, Firestore,
 * Firebase Storage, Razorpay Checkout, Google Fonts, and GSAP.
 */
export function buildContentSecurityPolicy(isDev = process.env.NODE_ENV === 'development'): string {
  const scriptSrc = [
    "'self'",
    'https://checkout.razorpay.com',
    'https://apis.google.com',
    'https://cdnjs.cloudflare.com',
  ];
  if (isDev) {
    // Vite HMR preamble uses inline module scripts in development
    scriptSrc.push("'unsafe-inline'");
  }

  const connectSrc = [
    "'self'",
    'https://*.googleapis.com',
    'https://*.firebaseio.com',
    'https://*.firebaseapp.com',
    'https://*.firebasestorage.app',
    'https://api.razorpay.com',
    'https://lumberjack.razorpay.com',
    'https://checkout.razorpay.com',
  ];
  if (isDev) {
    connectSrc.push('ws://localhost:*', 'ws://127.0.0.1:*', 'http://localhost:*', 'http://127.0.0.1:*');
  }

  const directives = [
    "default-src 'self'",
    `script-src ${scriptSrc.join(' ')}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https:",
    "media-src 'self' data: blob:",
    `connect-src ${connectSrc.join(' ')}`,
    "frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com https://*.firebaseapp.com https://accounts.google.com",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];

  return directives.join('; ');
}

/**
 * Returns true only when the request arrived over verified HTTPS in production
 * (or when ENABLE_HSTS=true over HTTPS). Prevents HSTS poisoning on plain HTTP.
 */
export function shouldEnableHsts(req: express.Request): boolean {
  const isProdOrExplicit =
    process.env.NODE_ENV === 'production' || process.env.ENABLE_HSTS === 'true';
  if (!isProdOrExplicit) return false;

  const forwardedProto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  return Boolean(req.secure || forwardedProto === 'https');
}

const ALLOWED_API_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD']);

/**
 * Explicitly rejects unsupported HTTP methods (e.g. TRACE, TRACK, CONNECT, PROPFIND)
 * on `/api/*` with `405 Method Not Allowed`.
 */
export function enforceAllowedApiMethods(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  if (!ALLOWED_API_METHODS.has(req.method.toUpperCase())) {
    res.setHeader('Allow', 'GET, POST, PUT, PATCH, DELETE, OPTIONS, HEAD');
    logSecurityEvent({
      event: 'unsupported_http_method',
      severity: 'warn',
      requestId: req.requestId,
      ip: req.ip,
      method: req.method,
      path: req.originalUrl,
      statusCode: 405,
    });
    return res.status(405).json({ error: 'Method not allowed.' });
  }
  return next();
}

/**
 * Bounded API request timeout middleware (30s default, 60s for AI `/api/gemini` routes).
 */
export function apiRequestTimeout(defaultMs = 30_000, aiMs = 60_000) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const isAiPath = req.path.startsWith('/gemini') || req.path.startsWith('/guest/scan');
    const timeoutMs = isAiPath ? aiMs : defaultMs;

    const timer = setTimeout(() => {
      if (res.headersSent || res.writableEnded) return;
      logSecurityEvent({
        event: 'api_request_timeout',
        severity: 'warn',
        requestId: req.requestId,
        uid: req.user?.uid,
        ip: req.ip,
        method: req.method,
        path: req.originalUrl,
        statusCode: 504,
        detail: `Exceeded ${timeoutMs}ms timeout`,
      });
      res.status(504).json({ error: 'Request timed out. Please try again.' });
    }, timeoutMs);

    res.on('finish', () => clearTimeout(timer));
    res.on('close', () => clearTimeout(timer));
    next();
  };
}
