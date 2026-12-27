import type { CommunityCategory, IdentityEntryMode } from "@/lib/community-types";

const DRAFT_KEY = "loopin:new-conversation";

export type Draft = {
  title: string;
  content: string;
  category: CommunityCategory | null;
  entryMode: IdentityEntryMode | null;
  imageUrl: string | null;
  savedAt: number | null;
};

export const emptyDraft: Draft = {
  title: "",
  content: "",
  category: null,
  entryMode: null,
  imageUrl: null,
  savedAt: null,
};

/** The conversation left unfinished on this device, or null. */
export function readDraft(): Draft | null {
  try {
    const saved = window.localStorage.getItem(DRAFT_KEY);
    if (!saved) return null;
    const parsed = JSON.parse(saved) as Partial<Draft> & {
      isAnonymous?: boolean;
    };
    return {
      ...emptyDraft,
      ...parsed,
      title: String(parsed.title ?? ""),
      content: String(parsed.content ?? ""),
      entryMode:
        parsed.entryMode ??
        (typeof parsed.isAnonymous === "boolean"
          ? parsed.isAnonymous
            ? "anonymous"
            : "public"
          : null),
    };
  } catch {
    // A broken local draft should never block a page.
    return null;
  }
}

/** Throws when this browser refuses to store it. */
export function saveDraft(draft: Draft) {
  window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
}

export function forgetDraft() {
  try {
    window.localStorage.removeItem(DRAFT_KEY);
  } catch {
    // Storage can be blocked. That must not look like a failed post.
  }
}
