import { 
  collection, 
  getDocs, 
  query, 
  where, 
} from 'firebase/firestore';
import { db, auth } from './firebase';
import { communityFetch } from './communityApi';
import { ForumPost, ForumComment, ForumReport, ReportReason } from '../types/forum';
import { checkContentSafety } from '../utils/moderation';

export interface PaginatedPostsResponse {
  posts: ForumPost[];
  pinnedPosts: ForumPost[];
  nextCursor: string | null;
  hasMore: boolean;
}

export interface PaginatedCommentsResponse {
  comments: ForumComment[];
  nextCursor: string | null;
  hasMore: boolean;
}

// --- Posts CRUD & Paginated Feed ---

export async function fetchForumPostsPage(params: {
  sort?: 'newest' | 'trending' | 'unanswered' | 'solved' | 'my-posts';
  category?: string;
  q?: string;
  limit?: number;
  cursor?: string | null;
}): Promise<PaginatedPostsResponse> {
  const sp = new URLSearchParams();
  if (params.sort) sp.set('sort', params.sort);
  if (params.category) sp.set('category', params.category);
  if (params.q) sp.set('q', params.q);
  if (params.limit) sp.set('limit', String(params.limit));
  if (params.cursor) sp.set('cursor', params.cursor);
  return await communityFetch<PaginatedPostsResponse>(`/api/community/posts?${sp.toString()}`, {
    method: 'GET',
  });
}

export async function fetchForumPostById(postId: string): Promise<ForumPost> {
  const res = await communityFetch<{ post: ForumPost }>(
    `/api/community/posts/${encodeURIComponent(postId)}`,
    { method: 'GET' }
  );
  return res.post;
}

export async function createForumPost(data: {
  title: string;
  content: string;
  category: 'question' | 'showcase' | 'tip' | 'discussion' | 'identification';
  photoUrl?: string | null;
  photoStoragePath?: string | null;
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
      photoStoragePath: data.photoStoragePath ?? null,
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
    photoStoragePath?: string | null;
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

// --- Comments CRUD & Pagination ---

export async function fetchPostCommentsPage(
  postId: string,
  params: { limit?: number; cursor?: string | null } = {}
): Promise<PaginatedCommentsResponse> {
  const sp = new URLSearchParams();
  if (params.limit) sp.set('limit', String(params.limit));
  if (params.cursor) sp.set('cursor', params.cursor);
  return await communityFetch<PaginatedCommentsResponse>(
    `/api/community/posts/${encodeURIComponent(postId)}/comments?${sp.toString()}`,
    { method: 'GET' }
  );
}

export async function addForumComment(
  postId: string,
  content: string,
  photoUrl?: string | null,
  photoStoragePath?: string | null
): Promise<string> {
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
        photoStoragePath: photoStoragePath ?? null,
      },
    }
  );
  return res.id;
}

export async function updateForumComment(
  postId: string,
  commentId: string,
  data: {
    content: string;
    photoUrl?: string | null;
    photoStoragePath?: string | null;
  }
) {
  const safety = checkContentSafety(data.content);
  if (!safety.isSafe) {
    throw new Error(safety.warningMessage || 'Content violates community guidelines.');
  }
  return await communityFetch<{ id: string; updated: boolean }>(
    `/api/community/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}`,
    {
      method: 'PATCH',
      body: {
        content: data.content.trim(),
        photoUrl: data.photoUrl,
        photoStoragePath: data.photoStoragePath,
      },
    }
  );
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
