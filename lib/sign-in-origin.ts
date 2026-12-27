import "server-only";

import { getCategoryDefinition } from "@/lib/community-categories";
import type { CommunityCategory } from "@/lib/community-types";
import { getConversation } from "@/lib/conversation";
import { safeNextPath } from "@/lib/safe-next-path";
import { authorInitial, findVoices, mostSeats } from "@/lib/voices";

export type Seat = { label: string; colour: number; anonymous: boolean };

/** What someone was doing before they had to sign in. */
export type SignInOrigin = {
  next: string;
  conversation: {
    path: string;
    title: string;
    category: CommunityCategory;
    tone: string;
    locked: boolean;
    people: number;
    seats: Seat[];
  } | null;
};

export async function getSignInOrigin(
  param: string | string[] | undefined,
): Promise<SignInOrigin> {
  const next = safeNextPath(typeof param === "string" ? param : null);
  const id = next.match(/^\/threads\/([0-9a-f-]{36})(?![^?#])/i)?.[1];
  // Signing in must still work when the conversation cannot be loaded.
  const found = id ? await getConversation(id).catch(() => null) : null;
  if (!found) return { next, conversation: null };

  const voices = [...findVoices(found).values()];
  return {
    next,
    conversation: {
      path: `/threads/${id}`,
      title: found.thread.title,
      category: found.thread.category,
      tone: getCategoryDefinition(found.thread.category).tone,
      locked: found.thread.isLocked,
      people: voices.length,
      seats: voices.slice(0, mostSeats).map(({ author, colour }) => ({
        label: authorInitial(author),
        colour,
        anonymous: author.isAnonymous,
      })),
    },
  };
}
