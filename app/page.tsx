import { CommunityHome } from "@/app/components/community/CommunityHome";
import { getCommunityHomeData } from "@/lib/community";
import type { CommunityLens } from "@/lib/community-types";

const validViews: CommunityLens[] = [
  "active",
  "latest",
  "unanswered",
  "following",
];

export const dynamic = "force-dynamic";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  const [{ threads, isAuthenticated }, params] = await Promise.all([
    getCommunityHomeData(),
    searchParams,
  ]);
  const initialLens = validViews.includes(params.view as CommunityLens)
    ? (params.view as CommunityLens)
    : "active";

  return (
    <CommunityHome
      initialThreads={threads}
      isAuthenticated={isAuthenticated}
      initialLens={initialLens}
    />
  );
}
