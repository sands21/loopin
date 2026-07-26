import type { Metadata } from "next";

import { ConversationView } from "@/app/components/community/ConversationView";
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
    description: conversation.thread.excerpt,
  };
}

export default async function ThreadPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const conversation = await getConversation(id);
  return <ConversationView initialConversation={conversation} />;
}
