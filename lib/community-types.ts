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

/** A conversation someone is in, and how they are in it. */
export interface ConversationSeat {
  id: string;
  relation: "opened" | "replied" | "following";
  joinedAt: string;
}

/** The same for the member themselves, with what only they may know. */
export interface MySeat extends ConversationSeat {
  /** Null when they are there by name. */
  aliasNumber: number | null;
  claimable: boolean;
  newCount: number;
  /** How many of the new replies answer something this member wrote. */
  newToYou: number;
  /** Names of the people who replied since the last visit. */
  spoke: string[];
  /** The newest reply to them, or the newest reply if none was to them. */
  latest: {
    id: string;
    person: PublicPerson;
    createdAt: string;
    excerpt: string;
    /** What they wrote that this answers, or null if it answers someone else. */
    answered: string | null;
    upvoteCount: number;
    hasUpvoted: boolean;
  } | null;
}

export interface MyActivity {
  claimable: ClaimableIdentity[];
  conversations: MySeat[];
  since: string;
  isFirstVisit: boolean;
  readAt: string;
}

export interface PublicProfile {
  name: string;
  avatarUrl: string | null;
  bio: string | null;
  joinedAt: string;
  isModerator: boolean;
  isYou: boolean;
  /** Only conversations by name, newest first. */
  conversations: ConversationSeat[];
}

export interface FoundReply {
  id: string;
  threadId: string;
  threadTitle: string;
  category: CommunityCategory;
  createdAt: string;
  excerpt: string;
  person: PublicPerson;
  replyingTo: string | null;
}

export interface FoundPerson {
  name: string;
  avatarUrl: string | null;
  conversationCount: number;
}
