import { firebaseAdmin } from '../services/firebase-admin';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MAX_NEWSLETTER_EMAIL_LENGTH = 160;
export const NEWSLETTER_COLLECTION = 'newsletterSubscribers';

export class NewsletterServiceError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, statusCode = 500, code = 'NEWSLETTER_ERROR') {
    super(message);
    this.name = 'NewsletterServiceError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function normalizeNewsletterEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const normalized = raw.trim().toLowerCase();
  if (!normalized || normalized.length > MAX_NEWSLETTER_EMAIL_LENGTH || !EMAIL_PATTERN.test(normalized)) {
    return null;
  }
  return normalized;
}

export interface SubscribeNewsletterResult {
  email: string;
  alreadySubscribed: boolean;
  subscribedAt: string;
}

/**
 * Durably subscribes a normalized email address in Firestore.
 * Uses a transaction so duplicate subscriptions are idempotent and never lose original subscribedAt.
 * Fails closed with 503 if Firestore is unavailable or persistence fails.
 */
export async function subscribeNewsletter(
  rawEmail: unknown,
  options?: { source?: string; now?: Date }
): Promise<SubscribeNewsletterResult> {
  const email = normalizeNewsletterEmail(rawEmail);
  if (!email) {
    throw new NewsletterServiceError(
      'Please enter a valid email address.',
      400,
      'INVALID_EMAIL'
    );
  }

  const db = firebaseAdmin?.adminDb;
  if (!db) {
    throw new NewsletterServiceError(
      'Subscription service is temporarily unavailable. Please try again later.',
      503,
      'FIRESTORE_UNAVAILABLE'
    );
  }

  const nowIso = (options?.now ?? new Date()).toISOString();
  const source = options?.source ?? 'landing_page';
  const docRef = db.collection(NEWSLETTER_COLLECTION).doc(email);

  try {
    return await db.runTransaction(async (tx) => {
      const snap = await tx.get(docRef);
      const existing = snap.exists ? snap.data() : undefined;

      if (existing && existing.subscribed === true) {
        const existingSubscribedAt =
          typeof existing.subscribedAt === 'string' ? existing.subscribedAt : nowIso;
        tx.set(
          docRef,
          {
            email,
            subscribed: true,
            updatedAt: nowIso,
          },
          { merge: true }
        );
        return {
          email,
          alreadySubscribed: true,
          subscribedAt: existingSubscribedAt,
        };
      }

      tx.set(
        docRef,
        {
          email,
          source,
          subscribed: true,
          subscribedAt: nowIso,
          unsubscribedAt: null,
          updatedAt: nowIso,
        },
        { merge: true }
      );
      return {
        email,
        alreadySubscribed: false,
        subscribedAt: nowIso,
      };
    });
  } catch (err) {
    console.error('[newsletterService] Failed to persist subscription:', {
      error: err instanceof Error ? err.message : String(err),
    });
    throw new NewsletterServiceError(
      'Could not save your subscription right now. Please try again in a moment.',
      503,
      'PERSISTENCE_FAILED'
    );
  }
}

/**
 * Durably marks a normalized email address as unsubscribed in Firestore.
 * Fails closed with 503 if Firestore is unavailable or persistence fails.
 */
export async function unsubscribeNewsletter(
  rawEmail: unknown,
  options?: { now?: Date }
): Promise<{ email: string; unsubscribedAt: string }> {
  const email = normalizeNewsletterEmail(rawEmail);
  if (!email) {
    throw new NewsletterServiceError(
      'Please provide a valid email address.',
      400,
      'INVALID_EMAIL'
    );
  }

  const db = firebaseAdmin?.adminDb;
  if (!db) {
    throw new NewsletterServiceError(
      'Subscription service is temporarily unavailable. Please try again later.',
      503,
      'FIRESTORE_UNAVAILABLE'
    );
  }

  const nowIso = (options?.now ?? new Date()).toISOString();
  const docRef = db.collection(NEWSLETTER_COLLECTION).doc(email);

  try {
    await docRef.set(
      {
        email,
        subscribed: false,
        unsubscribedAt: nowIso,
        updatedAt: nowIso,
      },
      { merge: true }
    );
    return { email, unsubscribedAt: nowIso };
  } catch (err) {
    console.error('[newsletterService] Failed to persist unsubscribe:', {
      error: err instanceof Error ? err.message : String(err),
    });
    throw new NewsletterServiceError(
      'Could not update your unsubscribe preference right now. Please try again in a moment.',
      503,
      'PERSISTENCE_FAILED'
    );
  }
}
