import { firebaseAdmin } from '../services/firebase-admin';

export const ACCOUNT_DELETION_BATCH_SIZE = 400;

export class AccountDeletionError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, statusCode = 500, code = 'ACCOUNT_DELETION_FAILED') {
    super(message);
    this.name = 'AccountDeletionError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface AccountDeletionTarget {
  collection: string;
  field: string;
  subcollections?: readonly string[];
}

export interface RetainedFinancialTarget {
  collection: string;
  field: string;
  action: 'anonymize_and_retain';
  retentionYears: number;
  reason: string;
}

export const USER_OWNED_COLLECTIONS: readonly AccountDeletionTarget[] = [
  { collection: 'plants', field: 'userId', subcollections: ['healthHistory'] },
  { collection: 'forumPosts', field: 'userId', subcollections: ['comments'] },
  { collection: 'reminders', field: 'userId' },
  { collection: 'careLogs', field: 'userId' },
  { collection: 'feedback', field: 'userId' },
  { collection: 'notifications', field: 'userId' },
  { collection: 'chatHistory', field: 'userId' },
  { collection: 'chatThreads', field: 'userId' },
  { collection: 'communityTips', field: 'userId' },
  { collection: 'tipVotes', field: 'userId' },
  { collection: 'forumReports', field: 'userId' },
  { collection: 'forumLikes', field: 'userId' },
  { collection: 'communityIdempotency', field: 'uid' },
];

export const USER_SINGLE_DOC_COLLECTIONS = [
  'users',
  'userPreferences',
  'scanQuotas',
  'userRoles',
  'subscriptions',
] as const;

/**
 * Financial and payment ledger collections are intentionally NOT deleted so
 * tax, GST invoicing, accounting, and chargeback/dispute obligations can be met.
 * Instead, their user linkage and direct PII are explicitly anonymized.
 */
export const RETAINED_FINANCIAL_COLLECTIONS: readonly RetainedFinancialTarget[] = [
  {
    collection: 'transactions',
    field: 'userId',
    action: 'anonymize_and_retain',
    retentionYears: 7,
    reason: 'Tax, GST invoicing, accounting, and payment dispute compliance.',
  },
  {
    collection: 'payments',
    field: 'userId',
    action: 'anonymize_and_retain',
    retentionYears: 7,
    reason: 'Tax, GST invoicing, accounting, and payment dispute compliance.',
  },
  {
    collection: 'refunds',
    field: 'userId',
    action: 'anonymize_and_retain',
    retentionYears: 7,
    reason: 'Financial audit trail and chargeback/dispute compliance.',
  },
  {
    collection: 'order_attempts',
    field: 'userId',
    action: 'anonymize_and_retain',
    retentionYears: 7,
    reason: 'Payment idempotency and fraud-prevention audit trail.',
  },
];

export const ANONYMIZED_USER_ID = 'deleted_user';

export interface DurableDeletionResult {
  jobId: string;
  status: 'completed';
  deletedAt: string;
  deletedCollections: string[];
  deletedCounts: Record<string, number>;
  retainedCollections: string[];
  anonymizedCounts: Record<string, number>;
}

function assertValidUid(uid: string): string {
  const trimmed = typeof uid === 'string' ? uid.trim() : '';
  if (!trimmed || trimmed.includes('/') || trimmed.includes('..') || trimmed.length > 128) {
    throw new AccountDeletionError(
      'Invalid user identifier for account deletion.',
      400,
      'INVALID_UID'
    );
  }
  return trimmed;
}

/**
 * Deletes all documents in a subcollection beneath `parentRef` in chunked batches.
 */
async function deleteSubcollectionInChunks(
  db: FirebaseFirestore.Firestore,
  parentRef: FirebaseFirestore.DocumentReference,
  subcollectionName: string,
  batchSize = ACCOUNT_DELETION_BATCH_SIZE
): Promise<number> {
  if (typeof parentRef.collection !== 'function') {
    return 0;
  }
  let totalDeleted = 0;
  while (true) {
    const snap = await parentRef
      .collection(subcollectionName)
      .limit(batchSize)
      .get();

    if (snap.empty) {
      break;
    }

    const batch = db.batch();
    for (const doc of snap.docs) {
      batch.delete(doc.ref);
    }
    await batch.commit();
    totalDeleted += snap.docs.length;

    if (snap.docs.length < batchSize) {
      break;
    }
  }
  return totalDeleted;
}

/**
 * Deletes all documents matching `where(field, '==', value)` in chunked batches
 * of at most `batchSize` (default 400, safely under Firestore's 500-write limit),
 * optionally deleting nested subcollections first.
 */
export async function deleteCollectionInChunks(
  db: FirebaseFirestore.Firestore,
  collectionName: string,
  field: string,
  value: string,
  batchSize = ACCOUNT_DELETION_BATCH_SIZE,
  subcollections?: readonly string[]
): Promise<number> {
  let totalDeleted = 0;
  while (true) {
    const snap = await db
      .collection(collectionName)
      .where(field, '==', value)
      .limit(batchSize)
      .get();

    if (snap.empty) {
      break;
    }

    if (subcollections && subcollections.length > 0) {
      for (const doc of snap.docs) {
        const data = typeof doc.data === 'function' ? doc.data() : undefined;
        if (data && data[field] !== undefined && data[field] !== value) {
          continue;
        }
        for (const sub of subcollections) {
          await deleteSubcollectionInChunks(db, doc.ref, sub, batchSize);
        }
      }
    }

    const batch = db.batch();
    let batchCount = 0;
    for (const doc of snap.docs) {
      const data = typeof doc.data === 'function' ? doc.data() : undefined;
      if (data && data[field] !== undefined && data[field] !== value) {
        continue;
      }
      batch.delete(doc.ref);
      batchCount += 1;
    }

    if (batchCount === 0) {
      break;
    }

    await batch.commit();
    totalDeleted += batchCount;

    if (snap.docs.length < batchSize) {
      break;
    }
  }
  return totalDeleted;
}

/**
 * Deletes all documents in a collection group matching `where(field, '==', value)`
 * in chunked batches, verifying ownership on each matched document.
 */
export async function deleteCollectionGroupInChunks(
  db: FirebaseFirestore.Firestore,
  collectionGroupName: string,
  field: string,
  value: string,
  batchSize = ACCOUNT_DELETION_BATCH_SIZE
): Promise<number> {
  if (typeof (db as any).collectionGroup !== 'function') {
    return 0;
  }

  let totalDeleted = 0;
  while (true) {
    const snap = await (db as any)
      .collectionGroup(collectionGroupName)
      .where(field, '==', value)
      .limit(batchSize)
      .get();

    if (snap.empty) {
      break;
    }

    const batch = db.batch();
    let batchCount = 0;
    for (const doc of snap.docs) {
      const data = typeof doc.data === 'function' ? doc.data() : undefined;
      if (!data || data[field] !== value) {
        continue;
      }
      batch.delete(doc.ref);
      batchCount += 1;
    }

    if (batchCount === 0) {
      break;
    }

    await batch.commit();
    totalDeleted += batchCount;

    if (snap.docs.length < batchSize) {
      break;
    }
  }
  return totalDeleted;
}

/**
 * Anonymizes user linkage and direct PII on retained financial ledger records
 * in chunked batches without deleting the underlying accounting/audit record.
 */
export async function anonymizeFinancialCollectionInChunks(
  db: FirebaseFirestore.Firestore,
  collectionName: string,
  field: string,
  uid: string,
  anonymizedAt: string,
  batchSize = ACCOUNT_DELETION_BATCH_SIZE
): Promise<number> {
  let totalAnonymized = 0;
  while (true) {
    const snap = await db
      .collection(collectionName)
      .where(field, '==', uid)
      .limit(batchSize)
      .get();

    if (snap.empty) {
      break;
    }

    const batch = db.batch();
    let batchCount = 0;
    for (const doc of snap.docs) {
      const data = typeof doc.data === 'function' ? doc.data() : undefined;
      if (data && data[field] !== undefined && data[field] !== uid) {
        continue;
      }
      const updatePayload = {
        [field]: ANONYMIZED_USER_ID,
        userEmail: null,
        email: null,
        originalAccountDeleted: true,
        anonymizedAt,
        retentionPolicy: 'statutory_financial_7y',
      };
      if (typeof (batch as any).update === 'function') {
        batch.update(doc.ref, updatePayload);
      } else {
        batch.set(doc.ref, updatePayload, { merge: true });
      }
      batchCount += 1;
    }

    if (batchCount === 0) {
      break;
    }

    await batch.commit();
    totalAnonymized += batchCount;

    if (snap.docs.length < batchSize) {
      break;
    }
  }
  return totalAnonymized;
}

/**
 * Deletes all Firebase Storage objects owned by `uid` under `community/{uid}/`.
 * Fails closed (throws 503) if Firebase Storage is unavailable.
 */
export async function deleteUserStorageMedia(uid: string): Promise<number> {
  const safeUid = assertValidUid(uid);
  const storage = firebaseAdmin?.adminStorage as any;
  if (!storage || typeof storage.bucket !== 'function') {
    throw new AccountDeletionError(
      'Storage service is unavailable. Account media cleanup cannot be confirmed.',
      503,
      'STORAGE_UNAVAILABLE'
    );
  }

  const bucket = storage.bucket();
  if (!bucket || typeof bucket.getFiles !== 'function') {
    throw new AccountDeletionError(
      'Storage bucket is unavailable. Account media cleanup cannot be confirmed.',
      503,
      'STORAGE_UNAVAILABLE'
    );
  }

  const prefix = `community/${safeUid}/`;
  let deletedCount = 0;
  let pageToken: string | undefined;

  do {
    const response = await bucket.getFiles({
      prefix,
      maxResults: 500,
      autoPaginate: false,
      ...(pageToken ? { pageToken } : {}),
    });

    const files = Array.isArray(response) ? response[0] || [] : [];
    const nextQuery = Array.isArray(response) ? response[1] : undefined;

    for (const file of files) {
      const fileName = typeof file?.name === 'string' ? file.name : '';
      if (!fileName.startsWith(prefix)) {
        continue;
      }
      await file.delete({ ignoreNotFound: true });
      deletedCount += 1;
    }

    pageToken = nextQuery && typeof nextQuery.pageToken === 'string' ? nextQuery.pageToken : undefined;
  } while (pageToken);

  return deletedCount;
}

/**
 * Executes a durable, resumable account erasure job tracked in `accountDeletionJobs/{uid}`.
 * - Fails closed if Firestore or Storage is unavailable.
 * - Locks and disables the Auth account (and revokes refresh tokens) before cleanup to prevent races.
 * - Deletes all user-owned collections, nested subcollections, cross-post comments, and Storage media.
 * - Explicitly anonymizes retained financial records (`transactions`, `payments`, `refunds`, `order_attempts`).
 */
export async function executeDurableAccountDeletion(params: {
  uid: string;
  email?: string;
  onCleanupNewsletter?: (email: string) => void;
  batchSize?: number;
}): Promise<DurableDeletionResult> {
  const uid = assertValidUid(params.uid);
  const { email, onCleanupNewsletter, batchSize = ACCOUNT_DELETION_BATCH_SIZE } = params;
  const db = firebaseAdmin?.adminDb;
  const auth = firebaseAdmin?.adminAuth;
  const nowIso = new Date().toISOString();

  if (!db) {
    throw new AccountDeletionError(
      'Database service is unavailable. Account deletion cannot proceed safely.',
      503,
      'FIRESTORE_UNAVAILABLE'
    );
  }

  const deletedCollections: string[] = [];
  const deletedCounts: Record<string, number> = {};
  const anonymizedCounts: Record<string, number> = {};
  const retainedCollections = RETAINED_FINANCIAL_COLLECTIONS.map((t) => t.collection);

  const jobRef = db.collection('accountDeletionJobs').doc(uid);
  const existingJobSnap = await jobRef.get();
  const existingData = existingJobSnap.exists ? existingJobSnap.data() : undefined;
  const completedSet = new Set<string>(
    Array.isArray(existingData?.completedCollections)
      ? existingData.completedCollections.filter((c): c is string => typeof c === 'string')
      : []
  );

  if (existingData?.deletedCounts && typeof existingData.deletedCounts === 'object') {
    Object.assign(deletedCounts, existingData.deletedCounts);
  }
  if (existingData?.anonymizedCounts && typeof existingData.anonymizedCounts === 'object') {
    Object.assign(anonymizedCounts, existingData.anonymizedCounts);
  }

  await jobRef.set(
    {
      uid,
      status: 'in_progress',
      deletionLocked: true,
      lockedAt: existingData?.lockedAt || nowIso,
      requestedAt: existingData?.requestedAt || nowIso,
      updatedAt: nowIso,
      completedCollections: Array.from(completedSet),
      deletedCounts,
      anonymizedCounts,
      retainedCollections,
      lastError: null,
    },
    { merge: true }
  );

  // Authoritative lock doc read by Firestore/Storage rules & auth middleware
  // to block existing sessions from writing new data or uploading media during cleanup.
  const lockRef = db.collection('accountDeletionLocks').doc(uid);
  await lockRef.set(
    {
      uid,
      locked: true,
      lockedAt: existingData?.lockedAt || nowIso,
      updatedAt: nowIso,
    },
    { merge: true }
  );

  const persistStep = async (stepKey: string) => {
    completedSet.add(stepKey);
    await jobRef.set(
      {
        updatedAt: new Date().toISOString(),
        completedCollections: Array.from(completedSet),
        deletedCounts,
        anonymizedCounts,
      },
      { merge: true }
    );
  };

  try {
    // 1. Lock the account before deleting data to prevent concurrent writes/uploads during cleanup.
    if (!completedSet.has('account_locked')) {
      if (auth) {
        try {
          if (typeof auth.updateUser === 'function') {
            await auth.updateUser(uid, { disabled: true });
          }
          if (typeof auth.revokeRefreshTokens === 'function') {
            await auth.revokeRefreshTokens(uid);
          }
        } catch (lockErr: any) {
          if (lockErr?.code !== 'auth/user-not-found') {
            throw lockErr;
          }
        }
      }
      await persistStep('account_locked');
    }

    // 2. Delete all user-owned top-level collections and their nested subcollections.
    for (const target of USER_OWNED_COLLECTIONS) {
      if (completedSet.has(target.collection)) {
        if ((deletedCounts[target.collection] ?? 0) > 0) {
          deletedCollections.push(target.collection);
        }
        continue;
      }
      const count = await deleteCollectionInChunks(
        db,
        target.collection,
        target.field,
        uid,
        batchSize,
        target.subcollections
      );
      deletedCounts[target.collection] = count;
      if (count > 0) {
        deletedCollections.push(target.collection);
      }
      await persistStep(target.collection);
    }

    // 3. Delete user's comments on other users' forum posts via collectionGroup.
    if (!completedSet.has('comments_collection_group')) {
      const groupCommentCount = await deleteCollectionGroupInChunks(
        db,
        'comments',
        'userId',
        uid,
        batchSize
      );
      deletedCounts.comments = groupCommentCount;
      if (groupCommentCount > 0) {
        deletedCollections.push('comments');
      }
      await persistStep('comments_collection_group');
    } else if ((deletedCounts.comments ?? 0) > 0) {
      deletedCollections.push('comments');
    }

    // 4. Delete nested subcollections under users/{uid} and scanQuotas/{uid}.
    if (!completedSet.has('user_nested_subcollections')) {
      const appStateCount = await deleteSubcollectionInChunks(
        db,
        db.collection('users').doc(uid),
        'appState',
        batchSize
      );
      const quotaReservationsCount = await deleteSubcollectionInChunks(
        db,
        db.collection('scanQuotas').doc(uid),
        'reservations',
        batchSize
      );
      deletedCounts['users/appState'] = appStateCount;
      deletedCounts['scanQuotas/reservations'] = quotaReservationsCount;
      if (appStateCount > 0) {
        deletedCollections.push('users/appState');
      }
      if (quotaReservationsCount > 0) {
        deletedCollections.push('scanQuotas/reservations');
      }
      await persistStep('user_nested_subcollections');
    }

    // 5. Delete user-owned Firebase Storage media (fails closed with 503 if Storage unavailable).
    if (!completedSet.has('storage_media')) {
      const storageCount = await deleteUserStorageMedia(uid);
      deletedCounts.storageMedia = storageCount;
      if (storageCount > 0) {
        deletedCollections.push('storageMedia');
      }
      await persistStep('storage_media');
    } else if ((deletedCounts.storageMedia ?? 0) > 0) {
      deletedCollections.push('storageMedia');
    }

    // 6. Explicitly anonymize retained financial records (tax/legal retention policy).
    if (!completedSet.has('financial_records_anonymization')) {
      for (const target of RETAINED_FINANCIAL_COLLECTIONS) {
        const count = await anonymizeFinancialCollectionInChunks(
          db,
          target.collection,
          target.field,
          uid,
          nowIso,
          batchSize
        );
        anonymizedCounts[target.collection] = count;
      }
      await persistStep('financial_records_anonymization');
    }

    // 7. Delete single-document user records and newsletter subscription.
    if (!completedSet.has('user_single_docs')) {
      const batch = db.batch();
      for (const col of USER_SINGLE_DOC_COLLECTIONS) {
        batch.delete(db.collection(col).doc(uid));
      }
      if (email) {
        const normalizedEmail = email.trim().toLowerCase();
        batch.delete(db.collection('newsletterSubscribers').doc(normalizedEmail));
        if (normalizedEmail !== email) {
          batch.delete(db.collection('newsletterSubscribers').doc(email));
        }
      }
      await batch.commit();
      deletedCollections.push('users', 'scanQuotas');
      await persistStep('user_single_docs');
    } else {
      deletedCollections.push('users', 'scanQuotas');
    }

    if (email && onCleanupNewsletter) {
      onCleanupNewsletter(email);
    }
  } catch (err) {
    await jobRef
      .set(
        {
          status: 'failed',
          deletionLocked: true,
          updatedAt: new Date().toISOString(),
          lastError: err instanceof Error ? err.message : String(err),
          completedCollections: Array.from(completedSet),
          deletedCounts,
          anonymizedCounts,
        },
        { merge: true }
      )
      .catch(() => {});
    throw err;
  }

  // 8. Delete the Firebase Auth user only after all data, Storage, and anonymization steps succeed.
  if (auth) {
    try {
      await auth.deleteUser(uid);
      deletedCollections.push('firebaseAuth');
    } catch (err: any) {
      if (err?.code === 'auth/user-not-found') {
        deletedCollections.push('firebaseAuth');
      } else {
        await jobRef
          .set(
            {
              status: 'failed',
              deletionLocked: true,
              updatedAt: new Date().toISOString(),
              lastError: err instanceof Error ? err.message : String(err),
              completedCollections: Array.from(completedSet),
              deletedCounts,
              anonymizedCounts,
            },
            { merge: true }
          )
          .catch(() => {});
        throw err;
      }
    }
  }

  const completedAt = new Date().toISOString();
  await jobRef.set(
    {
      status: 'completed',
      deletionLocked: true,
      updatedAt: completedAt,
      completedAt,
      completedCollections: Array.from(completedSet),
      deletedCounts,
      anonymizedCounts,
      retainedCollections,
      lastError: null,
    },
    { merge: true }
  );

  return {
    jobId: uid,
    status: 'completed',
    deletedAt: completedAt,
    deletedCollections,
    deletedCounts,
    retainedCollections,
    anonymizedCounts,
  };
}
