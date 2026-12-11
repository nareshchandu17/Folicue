export type CommunityRole = 'member' | 'moderator' | 'admin';

export type ForumCategory = 
  | 'all' 
  | 'question' 
  | 'showcase' 
  | 'tip' 
  | 'discussion' 
  | 'identification';

export interface ForumPost {
  id?: string;
  userId: string;
  userName: string;
  userEmail?: string;
  userAvatar?: string;
  authorRole?: CommunityRole;
  title: string;
  content: string;
  category: 'question' | 'showcase' | 'tip' | 'discussion' | 'identification';
  photoUrl?: string | null;
  photoStoragePath?: string | null;
  plantTag?: string | null;
  likesCount: number;
  commentsCount: number;
  trendingScore?: number;
  searchTokens?: string[];
  isPinned?: boolean;
  isSolved?: boolean;
  status: 'active' | 'hidden' | 'flagged' | 'deleted';
  flagCount?: number;
  createdAt: any;
  updatedAt?: any;
  editedAt?: any;
  hasLiked?: boolean;
}

export interface ForumComment {
  id?: string;
  postId: string;
  userId: string;
  userName: string;
  userAvatar?: string;
  userEmail?: string;
  authorRole?: CommunityRole;
  content: string;
  photoUrl?: string | null;
  photoStoragePath?: string | null;
  isSolution?: boolean;
  likesCount: number;
  status: 'active' | 'hidden';
  createdAt: any;
  updatedAt?: any;
  editedAt?: any;
  hasLiked?: boolean;
}

export type ReportReason = 
  | 'spam' 
  | 'harassment' 
  | 'misleading' 
  | 'inappropriate' 
  | 'other';

export interface ForumReport {
  id?: string;
  userId: string;
  userEmail?: string;
  targetType: 'post' | 'comment';
  targetId: string;
  postId: string;
  targetTitle?: string;
  targetContentSnippet?: string;
  reason: ReportReason;
  details?: string;
  status: 'pending' | 'reviewed' | 'dismissed' | 'actioned';
  reviewedBy?: string;
  reviewedAt?: any;
  createdAt: any;
}
