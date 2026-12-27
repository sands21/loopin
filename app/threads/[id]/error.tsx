"use client";

import { startTransition } from "react";
import { useRouter } from "next/navigation";

import { ConnectionLost } from "@/app/components/community/ConnectionLost";

export default function ConversationError({ reset }: { reset: () => void }) {
  const router = useRouter();
  return (
    <ConnectionLost
      onRetry={() =>
        // reset() alone re-renders the failed response, so fetch a new one too.
        startTransition(() => {
          router.refresh();
          reset();
        })
      }
    />
  );
}
