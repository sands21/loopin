import type { PublicAuthor, PublicConversation } from "@/lib/community-types";

const voiceColours = 6;
export const mostSeats = 12;

export type Voice = { author: PublicAuthor; key: string; colour: number };

// shortcut: public names are the only public identifier, so two members sharing a
// name and picture count as one voice; key on usernames once they are unique.
export function voiceKey(author: PublicAuthor) {
  return author.isAnonymous
    ? `anonymous-${author.aliasNumber}`
    : `${author.name}|${author.avatarUrl}|${Boolean(author.isYou)}`;
}

export function authorInitial(
  author: Pick<PublicAuthor, "name" | "aliasNumber" | "isAnonymous">,
) {
  return author.isAnonymous
    ? String(author.aliasNumber ?? 0).padStart(2, "0")
    : author.name.slice(0, 1).toUpperCase();
}

/** Everyone in a conversation by voice key, in order of arrival. */
export function findVoices({
  thread,
  posts,
}: Pick<PublicConversation, "thread" | "posts">) {
  const found = new Map<string, Voice>();
  for (const { author } of [thread, ...posts]) {
    const key = voiceKey(author);
    if (!found.has(key)) {
      found.set(key, { author, key, colour: found.size % voiceColours });
    }
  }
  return found;
}
