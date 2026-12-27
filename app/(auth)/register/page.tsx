import type { Metadata } from "next";

import { SignIn } from "@/app/components/community/SignIn";
import { getSignInOrigin } from "@/lib/sign-in-origin";

export const metadata: Metadata = { title: "Create an account" };

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function RegisterPage({ searchParams }: Props) {
  const { next } = await searchParams;
  return <SignIn mode="up" origin={await getSignInOrigin(next)} />;
}
