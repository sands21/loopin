"use client";

import { useState } from "react";

import { supabase } from "@/lib/supabase/client";

export function SignOut() {
  const [state, setState] = useState<"ready" | "leaving" | "failed">("ready");

  const signOut = async () => {
    setState("leaving");
    const { error } = await supabase.auth.signOut({ scope: "local" });
    // A full load, so nothing of theirs stays on screen or in memory.
    if (error) setState("failed");
    else window.location.assign("/");
  };

  return (
    <>
      <button type="button" disabled={state === "leaving"} onClick={signOut}>
        {state === "leaving" ? "Signing out…" : "Sign out"}
      </button>
      {state === "failed" ? (
        <span role="alert">That did not go through. You are still signed in.</span>
      ) : null}
    </>
  );
}
