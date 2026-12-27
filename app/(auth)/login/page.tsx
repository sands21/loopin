import type { Metadata } from "next";

import { SignIn } from "@/app/components/community/SignIn";
import { getSignInOrigin } from "@/lib/sign-in-origin";

export const metadata: Metadata = { title: "Sign in" };

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function LoginPage({ searchParams }: Props) {
  const { next, problem } = await searchParams;
  return (
    <SignIn mode="in" origin={await getSignInOrigin(next)} problem={problem} />
  );
}
