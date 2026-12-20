import { firebaseAdmin } from '../services/firebase-admin';

export const ACCOUNT_DELETION_BATCH_SIZE = 400;

export interface AccountDeletionTarget {
  collection: string;
  field: string;
}

export const USER_OWNED_COLLECTIONS: readonly AccountDeletionTarget[] = [
  { collection: 'plants', field: 'userId' },
  { collection: 'reminders', field: 'userId' },
  { collection: 'chatThreads', field: 'userId' },
  { collection: 'notifications', field: 'userId' },
  { collection: 'fcmTokens', field: 'userId' },
  { collection: 'communityPosts', field: 'authorId' },
  { collection: 'communityComments', field: 'authorId' },
  { collection: 'communityTips', field: 'authorId' },
];

export const USER_SINGLE_DOC_COLLECTIONS = [
  'users',
  'scanQuotas',
  'userRoles',
  'subscriptions',
] as const;

export interface DurableDeletionResult {
  jobId: string;
  status: 'completed';
  deletedAt: string;
  deletedCollections: string[];
  deletedCounts: Record<string, number>;
}

/**
 * Deletes all documents matching `where(field, '==', value)` in chunked batches
 * of at most `batchSize` (default 400, safely under Firestore's 500-write limit).
 */
export async function deleteCollectionInChunks(
  db: FirebaseFirestore.Firestore,
  collectionName: string,
  field: string,
  value: string,
  batchSize = ACCOUNT_DELETION_BATCH_SIZE
): Promise<number> {
  let totalDeleted = 0;
  // Loop until no matching documents remain; each batch stays <= batchSize
  // so large user collections never exceed Firestore's 500-operation batch limit.
  while (true) {
    const snap = await db
      .collection(collectionName)
      .where(field, '==', value)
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
 * Executes a durable, resumable account erasure job tracked in `accountDeletionJobs/{uid}`.
 * Safe across large collections (>500 docs) and partial-failure retries.
 */
export async function executeDurableAccountDeletion(params: {
  uid: string;
  email?: string;
  onCleanupNewsletter?: (email: string) => void;
  batchSize?: number;
}): Promise<DurableDeletionResult> {
  const { uid, email, onCleanupNewsletter, batchSize = ACCOUNT_DELETION_BATCH_SIZE } = params;
  const db = firebaseAdmin?.adminDb;
  const auth = firebaseAdmin?.adminAuth;
  const nowIso = new Date().toISOString();

  const deletedCollections: string[] = [];
  const deletedCounts: Record<string, number> = {};

  if (db) {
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

    await jobRef.set(
      {
        uid,
        email: email || null,
        status: 'in_progress',
        requestedAt: existingData?.requestedAt || nowIso,
        updatedAt: nowIso,
        completedCollections: Array.from(completedSet),
        deletedCounts,
        lastError: null,
      },
      { merge: true }
    );

    try {
      for (const target of USER_OWNED_COLLECTIONS) {
        if (completedSet.has(target.collection)) {
          deletedCollections.push(target.collection);
          continue;
        }
        const count = await deleteCollectionInChunks(
          db,
          target.collection,
          target.field,
          uid,
          batchSize
        );
        deletedCounts[target.collection] = count;
        completedSet.add(target.collection);
        if (count > 0) {
          deletedCollections.push(target.collection);
        }
        await jobRef.set(
          {
            updatedAt: new Date().toISOString(),
            completedCollections: Array.from(completedSet),
            deletedCounts,
          },
          { merge: true }
        );
      }

      if (!completedSet.has('user_single_docs')) {
        const batch = db.batch();
        for (const col of USER_SINGLE_DOC_COLLECTIONS) {
          batch.delete(db.collection(col).doc(uid));
        }
        if (email) {
          batch.delete(db.collection('newsletterSubscribers').doc(email));
        }
        await batch.commit();
        completedSet.add('user_single_docs');
        deletedCollections.push('users', 'scanQuotas');
        await jobRef.set(
          {
            updatedAt: new Date().toISOString(),
            completedCollections: Array.from(completedSet),
          },
          { merge: true }
        );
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
            updatedAt: new Date().toISOString(),
            lastError: err instanceof Error ? err.message : String(err),
            completedCollections: Array.from(completedSet),
            deletedCounts,
          },
          { merge: true }
        )
        .catch(() => {});
      throw err;
    }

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
                updatedAt: new Date().toISOString(),
                lastError: err instanceof Error ? err.message : String(err),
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
        updatedAt: completedAt,
        completedAt,
        completedCollections: Array.from(completedSet),
        deletedCounts,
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
    };
  }

  if (email && onCleanupNewsletter) {
    onCleanupNewsletter(email);
  }

  if (auth) {
    await auth.deleteUser(uid);
    deletedCollections.push('firebaseAuth');
  }

  return {
    jobId: uid,
    status: 'completed',
    deletedAt: nowIso,
    deletedCollections,
    deletedCounts,
  };
}
