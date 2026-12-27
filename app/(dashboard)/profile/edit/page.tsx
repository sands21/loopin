import type { Metadata } from "next";

import { ProfileEditor } from "@/app/components/community/ProfileEditor";
import { getMyActivity } from "@/lib/community";
import { getMyProfile } from "@/lib/my-profile";

export const metadata: Metadata = {
  title: "Edit your profile",
};

export const dynamic = "force-dynamic";

export default async function EditProfilePage() {
  const profile = await getMyProfile("/profile/edit");
  const { conversations } = await getMyActivity();
  const joined = conversations.filter((seat) => seat.relation !== "following");
  const named = joined.filter((seat) => seat.aliasNumber === null).length;
  return (
    <ProfileEditor profile={profile} named={named} anonymous={joined.length - named} />
  );
}
