import { 
  collection, 
  query, 
  where, 
  orderBy, 
  limit,
  onSnapshot, 
} from 'firebase/firestore';
import { db } from './firebase';
import { communityFetch } from './communityApi';

export interface CommunityTip {
  id: string;
  userId: string;
  userName?: string;
  plantCategory?: string;
  title?: string;
  tip: string;
  photoUrl?: string | null;
  photoStoragePath?: string | null;
  isCurated: boolean;
  upvotes?: number;
  downvotes?: number;
  userVote?: 'up' | 'down' | null;
  createdAt: any;
  updatedAt?: any;
  editedAt?: any;
}

export interface PaginatedTipsResponse {
  tips: CommunityTip[];
  nextCursor: string | null;
  hasMore: boolean;
}

export async function fetchTipsPage(params: {
  category?: string;
  curatedOnly?: boolean;
  q?: string;
  limit?: number;
  cursor?: string | null;
} = {}): Promise<PaginatedTipsResponse> {
  const sp = new URLSearchParams();
  if (params.category) sp.set('category', params.category);
  if (params.curatedOnly) sp.set('curatedOnly', 'true');
  if (params.q) sp.set('q', params.q);
  if (params.limit) sp.set('limit', String(params.limit));
  if (params.cursor) sp.set('cursor', params.cursor);
  return await communityFetch<PaginatedTipsResponse>(`/api/community/tips?${sp.toString()}`, {
    method: 'GET',
  });
}

export async function fetchTipById(tipId: string): Promise<CommunityTip> {
  const res = await communityFetch<{ tip: CommunityTip }>(
    `/api/community/tips/${encodeURIComponent(tipId)}`,
    { method: 'GET' }
  );
  return res.tip;
}

export async function submitTip(tipData: { 
  tip: string; 
  title?: string; 
  plantCategory?: string;
  photoUrl?: string | null;
  photoStoragePath?: string | null;
}) {
  return await communityFetch<{ id: string }>('/api/community/tips', {
    method: 'POST',
    body: {
      title: tipData.title,
      tip: tipData.tip,
      plantCategory: tipData.plantCategory,
      photoUrl: tipData.photoUrl ?? null,
      photoStoragePath: tipData.photoStoragePath ?? null,
    },
  });
}

export async function updateTip(
  tipId: string,
  tipData: {
    title?: string;
    tip?: string;
    plantCategory?: string;
    photoUrl?: string | null;
    photoStoragePath?: string | null;
  }
) {
  return await communityFetch<{ id: string; updated: boolean }>(
    `/api/community/tips/${encodeURIComponent(tipId)}`,
    {
      method: 'PATCH',
      body: tipData,
    }
  );
}

export function subscribeToTips(callback: (tips: CommunityTip[]) => void, curatedOnly: boolean = false) {
  let q = query(collection(db, 'communityTips'), orderBy('createdAt', 'desc'), limit(20));
  
  if (curatedOnly) {
    q = query(collection(db, 'communityTips'), where('isCurated', '==', true), orderBy('createdAt', 'desc'), limit(20));
  }

  return onSnapshot(q, (snapshot) => {
    const tips = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    })) as CommunityTip[];
    callback(tips);
  }, (err) => {
    console.warn('Community tips snapshot warning:', err.message);
    callback([]);
  });
}

export async function deleteTip(tipId: string) {
  return await communityFetch<{ id: string; deleted: boolean }>(
    `/api/community/tips/${encodeURIComponent(tipId)}`,
    { method: 'DELETE' }
  );
}

export async function curateTip(tipId: string, isCurated: boolean) {
  return await communityFetch<{ id: string; isCurated: boolean }>(
    `/api/community/tips/${encodeURIComponent(tipId)}/curate`,
    {
      method: 'POST',
      body: { isCurated },
    }
  );
}
