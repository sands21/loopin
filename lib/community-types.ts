export type CommunityCategory =
  | "Tech & Science"
  | "Creative"
  | "Culture"
  | "Life & Work"
  | "Games & Play"
  | "Everything Else";

export type CommunityLens = "active" | "latest" | "unanswered" | "following";

export type IdentityEntryMode = "public" | "anonymous";

export type PublicIdentityKind = "public" | "anonymous" | "claimed";

export type ViewerIdentityState =
  | "not_joined"
  | "public"
  | "anonymous_locked"
  | "anonymous_claimable"
  | "claimed";

export interface PublicAuthor {
  kind: PublicIdentityKind;
  name: string;
  avatarUrl: string | null;
  aliasNumber: number | null;
  isAnonymous: boolean;
  isModerator: boolean;
  claimedAt: string | null;
  isYou: boolean;
}

/** Someone in a conversation, without anything that links them elsewhere. */
export type PublicPerson = Pick<
  PublicAuthor,
  "kind" | "name" | "aliasNumber" | "isModerator" | "isYou"
>;

export interface ViewerConversationIdentity {
  state: ViewerIdentityState;
  aliasNumber: number | null;
  contributionCount: number;
  canClaim: boolean;
  claimedAt: string | null;
}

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
  author: PublicAuthor;
  /** In order of arrival, opener first, at most 12. */
  participants: PublicPerson[];
  participantCount: number;
  latestReply: {
    person: PublicPerson;
    createdAt: string;
    excerpt: string;
  } | null;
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
  author: PublicAuthor;
  viewer: {
    ownsPost: boolean;
    hasUpvoted: boolean;
  };
}

export interface PublicConversation {
  thread: Omit<
    PublicThread,
    "participants" | "participantCount" | "latestReply"
  > & {
    content: string;
    followCount: number;
  };
  posts: PublicConversationPost[];
  viewer: {
    isAuthenticated: boolean;
    displayName: string | null;
    canModerate: boolean;
    identity: ViewerConversationIdentity;
  };
}

export interface ClaimableIdentity {
  threadId: string;
  title: string;
  aliasNumber: number;
  claimUnlockedAt: string;
  contributionCount: number;
}
