import { 
  collection, 
  query, 
  where, 
  orderBy, 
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
  isCurated: boolean;
  upvotes?: number;
  downvotes?: number;
  createdAt: any;
}

export async function submitTip(tipData: { 
  tip: string; 
  title?: string; 
  plantCategory?: string;
}) {
  return await communityFetch<{ id: string }>('/api/community/tips', {
    method: 'POST',
    body: {
      title: tipData.title,
      tip: tipData.tip,
      plantCategory: tipData.plantCategory,
    },
  });
}

export function subscribeToTips(callback: (tips: CommunityTip[]) => void, curatedOnly: boolean = false) {
  let q = query(collection(db, 'communityTips'), orderBy('createdAt', 'desc'));
  
  if (curatedOnly) {
    q = query(collection(db, 'communityTips'), where('isCurated', '==', true), orderBy('createdAt', 'desc'));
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
