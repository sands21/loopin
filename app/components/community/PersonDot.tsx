import Image from "next/image";

import { authorInitial } from "@/lib/voices";
import type { PublicPerson } from "@/lib/community-types";

/** A small round person: picture or initial, hollow with a number when anonymous. */
export function PersonDot({
  person,
  avatarUrl = null,
}: {
  person: Pick<PublicPerson, "name" | "aliasNumber">;
  avatarUrl?: string | null;
}) {
  const isAnonymous = person.aliasNumber !== null;
  return (
    <span
      className={`person-dot ${isAnonymous ? "anonymous" : ""}`}
      aria-hidden="true"
    >
      {avatarUrl ? (
        <Image src={avatarUrl} alt="" width={92} height={92} />
      ) : (
        authorInitial({ ...person, isAnonymous })
      )}
    </span>
  );
}
