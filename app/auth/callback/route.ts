import { NextRequest, NextResponse } from "next/server";

import { safeNextPath } from "@/lib/safe-next-path";
import { createServerSupabaseClient } from "@/lib/supabase/server";

/** Google, GitHub and every emailed link come back here. */
export async function GET(request: NextRequest) {
  const params = new URL(request.url).searchParams;
  const code = params.get("code");
  const next = safeNextPath(params.get("next"));
  const supabase = await createServerSupabaseClient();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, request.url));
  }

  // Opening a used link again is harmless when it already signed this browser in.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) return NextResponse.redirect(new URL(next, request.url));

  const wanted = new URL(next, request.url);
  const resetting = wanted.pathname === "/reset-password";
  const login = new URL("/login", request.url);
  login.searchParams.set(
    "problem",
    resetting
      ? "reset"
      : code || params.get("error_code")?.startsWith("otp_")
        ? "link"
        : "provider",
  );
  login.searchParams.set(
    "next",
    resetting ? safeNextPath(wanted.searchParams.get("next")) : next,
  );
  return NextResponse.redirect(login);
}
