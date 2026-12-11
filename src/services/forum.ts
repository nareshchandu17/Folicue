import { 
  collection, 
  getDocs, 
  query, 
  where, 
  orderBy, 
  limit, 
  onSnapshot,
} from 'firebase/firestore';
import { db, auth } from './firebase';
import { communityFetch } from './communityApi';
import { ForumPost, ForumComment, ForumReport, ReportReason } from '../types/forum';
import { checkContentSafety } from '../utils/moderation';

// --- Posts CRUD ---

export async function createForumPost(data: {
  title: string;
  content: string;
  category: 'question' | 'showcase' | 'tip' | 'discussion' | 'identification';
  photoUrl?: string | null;
  plantTag?: string | null;
}): Promise<string> {
  const safety = checkContentSafety(data.content, data.title);
  if (!safety.isSafe) {
    throw new Error(safety.warningMessage || 'Content violates community guidelines.');
  }

  const res = await communityFetch<{ id: string }>('/api/community/posts', {
    method: 'POST',
    body: {
      title: data.title.trim(),
      content: data.content.trim(),
      category: data.category,
      photoUrl: data.photoUrl ?? null,
      plantTag: data.plantTag?.trim() || null,
    },
  });
  return res.id;
}

export async function updateForumPost(
  postId: string,
  data: {
    title?: string;
    content?: string;
    category?: 'question' | 'showcase' | 'tip' | 'discussion' | 'identification';
    photoUrl?: string | null;
    plantTag?: string | null;
  }
) {
  return await communityFetch<{ id: string; updated: boolean }>(
    `/api/community/posts/${encodeURIComponent(postId)}`,
    {
      method: 'PATCH',
      body: data,
    }
  );
}

export function subscribeToForumPosts(
  callback: (posts: ForumPost[]) => void,
  category: string = 'all',
  isMod: boolean = false
) {
  const path = 'forumPosts';
  try {
    const constraints: any[] = [];
    if (!isMod) {
      constraints.push(where('status', 'in', ['active', 'flagged']));
    }
    if (category !== 'all') {
      constraints.push(where('category', '==', category));
    }
    constraints.push(orderBy('createdAt', 'desc'));
    constraints.push(limit(50));

    const q = query(collection(db, path), ...constraints);

    return onSnapshot(q, (snapshot) => {
      const livePosts = snapshot.docs.map(d => ({
        id: d.id,
        ...d.data()
      })) as ForumPost[];
      callback(livePosts);
    }, (error) => {
      console.warn('Forum posts snapshot note:', error.message);
      callback([]);
    });
  } catch (err) {
    console.error('Error listening to forum posts:', err);
    return () => {};
  }
}

export async function toggleLikePost(
  postId: string,
  _currentHasLiked?: boolean
): Promise<{ liked: boolean; likesCount: number }> {
  return await communityFetch<{ liked: boolean; likesCount: number }>(
    `/api/community/posts/${encodeURIComponent(postId)}/like`,
    { method: 'POST' }
  );
}

export async function getUserLikedPostIds(): Promise<Set<string>> {
  if (!auth.currentUser) return new Set();
  const path = 'forumLikes';
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', auth.currentUser.uid),
      where('targetType', '==', 'post')
    );
    const snap = await getDocs(q);
    const set = new Set<string>();
    snap.forEach(d => {
      const data = d.data();
      if (data.targetId) set.add(data.targetId);
    });
    return set;
  } catch {
    return new Set();
  }
}

export async function deleteForumPost(postId: string) {
  return await communityFetch<{ id: string; deleted: boolean }>(
    `/api/community/posts/${encodeURIComponent(postId)}`,
    { method: 'DELETE' }
  );
}

export async function togglePinPost(postId: string, isPinned: boolean) {
  return await communityFetch<{ id: string; isPinned: boolean }>(
    `/api/community/posts/${encodeURIComponent(postId)}/pin`,
    {
      method: 'POST',
      body: { isPinned: !isPinned },
    }
  );
}

export async function hideForumPost(postId: string, status: 'active' | 'hidden' = 'hidden') {
  return await communityFetch<{ id: string; status: 'active' | 'hidden' }>(
    `/api/community/posts/${encodeURIComponent(postId)}/visibility`,
    {
      method: 'POST',
      body: { status },
    }
  );
}

// --- Comments CRUD ---

export function subscribeToPostComments(
  postId: string,
  callback: (comments: ForumComment[]) => void
) {
  const path = `forumPosts/${postId}/comments`;
  try {
    const q = query(
      collection(db, 'forumPosts', postId, 'comments'),
      orderBy('createdAt', 'asc')
    );

    return onSnapshot(q, (snapshot) => {
      const comments = snapshot.docs.map(d => ({
        id: d.id,
        ...d.data()
      })) as ForumComment[];
      callback(comments);
    }, (err) => {
      console.warn('Comments snapshot warning:', err.message);
      callback([]);
    });
  } catch (err) {
    console.error('Error listening to comments:', err);
    return () => {};
  }
}

export async function addForumComment(postId: string, content: string, photoUrl?: string | null): Promise<string> {
  const safety = checkContentSafety(content);
  if (!safety.isSafe) {
    throw new Error(safety.warningMessage || 'Content violates community guidelines.');
  }

  const res = await communityFetch<{ id: string }>(
    `/api/community/posts/${encodeURIComponent(postId)}/comments`,
    {
      method: 'POST',
      body: {
        content: content.trim(),
        photoUrl: photoUrl ?? null,
      },
    }
  );
  return res.id;
}

export async function toggleMarkSolution(postId: string, commentId: string, isSolution: boolean) {
  return await communityFetch<{ postId: string; commentId: string; isSolution: boolean }>(
    `/api/community/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/solution`,
    {
      method: 'POST',
      body: { isSolution: !isSolution },
    }
  );
}

export async function deleteForumComment(postId: string, commentId: string) {
  return await communityFetch<{ id: string; deleted: boolean }>(
    `/api/community/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}`,
    { method: 'DELETE' }
  );
}

// --- Reports & Moderation ---

export async function submitForumReport(report: {
  targetType: 'post' | 'comment';
  targetId: string;
  postId: string;
  targetTitle?: string;
  targetContentSnippet?: string;
  reason: ReportReason;
  details?: string;
}) {
  return await communityFetch<{ id: string }>('/api/community/reports', {
    method: 'POST',
    body: {
      targetType: report.targetType,
      targetId: report.targetId,
      postId: report.postId,
      targetTitle: report.targetTitle ?? null,
      targetContentSnippet: report.targetContentSnippet ?? null,
      reason: report.reason,
      details: report.details?.trim() || null,
    },
  });
}

export async function getPendingReports(): Promise<ForumReport[]> {
  if (!auth.currentUser) return [];
  const res = await communityFetch<{ reports: ForumReport[] }>('/api/community/reports', {
    method: 'GET',
  });
  return res.reports || [];
}

export async function updateReportStatus(
  reportId: string,
  status: 'reviewed' | 'dismissed' | 'actioned',
  moderationAction: 'none' | 'hide' | 'delete' = 'none'
) {
  return await communityFetch<{ id: string; status: string }>(
    `/api/community/reports/${encodeURIComponent(reportId)}/process`,
    {
      method: 'POST',
      body: { status, moderationAction },
    }
  );
}
