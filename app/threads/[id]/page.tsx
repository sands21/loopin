import type { Metadata } from "next";

import { ConversationView } from "@/app/components/community/ConversationView";
import { getCommunityHomeData } from "@/lib/community";
import { plainExcerpt } from "@/lib/excerpt";
import { getConversation } from "@/lib/conversation";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const conversation = await getConversation(id);
  return {
    title: conversation.thread.title,
    description: plainExcerpt(conversation.thread.excerpt),
  };
}

export default async function ThreadPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  // shortcut: loads the whole community for three links; give "Next door" its own
  // query once there are more than a few hundred conversations.
  const [conversation, { threads }] = await Promise.all([
    getConversation(id),
    getCommunityHomeData(),
  ]);
  const nextDoor = threads.filter((thread) => thread.id !== id).slice(0, 3);
  return (
    <ConversationView initialConversation={conversation} nextDoor={nextDoor} />
  );
}
