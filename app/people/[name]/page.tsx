import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import {
  NamedConversations,
  ProfileHead,
  seatThreads,
} from "@/app/components/community/ProfileView";
import { getCommunityHomeData, getPublicProfile } from "@/lib/community";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ name: string }> };

async function findPerson({ params }: Props) {
  const person = await getPublicProfile(decodeURIComponent((await params).name));
  return person ?? notFound();
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { name, bio } = await findPerson(props);
  return { title: name, description: bio ?? `${name} on Loopin` };
}

export default async function PersonPage(props: Props) {
  const [person, { threads, failed }] = await Promise.all([
    findPerson(props),
    getCommunityHomeData(),
  ]);
  if (failed) throw new Error("The conversations could not be loaded.");
  const seated = seatThreads(person.conversations, threads);

  return (
    <main className="boxes-page profile-page">
      <ProfileHead person={person} named={seated}>
        {person.isYou ? (
          <>
            <Link href="/profile" className="button">
              Back to your view
            </Link>
            <span>This is what everyone else sees.</span>
          </>
        ) : null}
      </ProfileHead>
      <div className="profile-columns profile-public">
        <NamedConversations name={person.name} seated={seated} />
      </div>
    </main>
  );
}
