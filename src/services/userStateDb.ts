import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db, auth } from './firebase';

/**
 * Reads a user-scoped document from `users/{uid}/appState/{stateId}` in Firestore,
 * falling back to `localStorage` if unauthenticated or offline.
 */
export async function loadUserAppState<T>(
  stateId: string,
  localStorageKey?: string
): Promise<T | null> {
  const uid = auth.currentUser?.uid;

  if (uid) {
    try {
      const snap = await getDoc(doc(db, 'users', uid, 'appState', stateId));
      if (snap.exists()) {
        const payload = snap.data()?.value as T | undefined;
        if (payload !== undefined) {
          if (localStorageKey && typeof window !== 'undefined') {
            try {
              localStorage.setItem(localStorageKey, JSON.stringify(payload));
            } catch {
              // ignore quota errors
            }
          }
          return payload;
        }
      }
    } catch (err) {
      console.warn(`Could not load ${stateId} from Firestore (using cache):`, err);
    }
  }

  if (localStorageKey && typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(localStorageKey);
      if (raw) return JSON.parse(raw) as T;
    } catch {
      // ignore parse errors
    }
  }

  return null;
}

/**
 * Persists a user-scoped document to `users/{uid}/appState/{stateId}` in Firestore
 * and updates the local cache for offline/instant startup.
 */
export async function saveUserAppState<T>(
  stateId: string,
  value: T,
  localStorageKey?: string
): Promise<void> {
  if (localStorageKey && typeof window !== 'undefined') {
    try {
      localStorage.setItem(localStorageKey, JSON.stringify(value));
    } catch {
      // ignore storage errors
    }
  }

  const uid = auth.currentUser?.uid;
  if (!uid) return;

  try {
    await setDoc(
      doc(db, 'users', uid, 'appState', stateId),
      {
        userId: uid,
        value,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    console.warn(`Could not persist ${stateId} to Firestore:`, err);
  }
}

/**
 * Persists plant-specific sub-fields (growthHistory, fertilizerLogs, fertilizerIntervalDays)
 * directly to `plants/{plantId}` in Firestore when the plant is saved in Firestore.
 */
export async function updatePlantMetadataInDb(
  plantId: string,
  fields: Record<string, unknown>
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  if (
    plantId.startsWith('scanned-') ||
    plantId.startsWith('guide-plant-') ||
    plantId.startsWith('cloud-plant-')
  ) {
    return;
  }

  try {
    await setDoc(
      doc(db, 'plants', plantId),
      {
        ...fields,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    console.warn(`Could not update plant ${plantId} metadata in Firestore:`, err);
  }
}
