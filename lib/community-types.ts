export type CommunityCategory =
  | "Tech & Science"
  | "Creative"
  | "Culture"
  | "Life & Work"
  | "Games & Play"
  | "Everything Else";

export type CommunityLens = "active" | "latest" | "unanswered" | "following";

export interface PublicThread {
  id: string;
  title: string;
  excerpt: string;
  category: CommunityCategory;
  createdAt: string;
  lastPostAt: string | null;
  imageUrl: string | null;
  isPinned: boolean;
  isLocked: boolean;
  replyCount: number;
  upvoteCount: number;
  author: {
    name: string;
    avatarUrl: string | null;
    isAnonymous: boolean;
    isModerator: boolean;
  };
  viewer: {
    ownsThread: boolean;
    hasUpvoted: boolean;
    isFollowing: boolean;
  };
}

export interface PublicConversationPost {
  id: string;
  content: string;
  imageUrl: string | null;
  parentId: string | null;
  createdAt: string;
  upvoteCount: number;
  isSolution: boolean;
  author: {
    name: string;
    avatarUrl: string | null;
    isAnonymous: boolean;
    isModerator: boolean;
  };
  viewer: {
    ownsPost: boolean;
    hasUpvoted: boolean;
  };
}

export interface PublicConversation {
  thread: PublicThread & {
    content: string;
    followCount: number;
  };
  posts: PublicConversationPost[];
  viewer: {
    isAuthenticated: boolean;
    displayName: string | null;
    canModerate: boolean;
  };
}
