import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { NewPassword } from "@/app/components/community/SignIn";
import { getSignInOrigin } from "@/lib/sign-in-origin";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Choose a new password" };

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/** Reached from the emailed link, which signs people in on the way here. */
export default async function ResetPasswordPage({ searchParams }: Props) {
  const origin = await getSignInOrigin((await searchParams).next);
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect(`/login?problem=reset&next=${encodeURIComponent(origin.next)}`);
  }
  return <NewPassword origin={origin} email={user.email ?? ""} />;
}
