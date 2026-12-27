import type { PublicPerson } from "@/lib/community-types";

export function PersonName({ person }: { person: PublicPerson }) {
  return (
    <>
      <strong>
        {person.name}
        {person.isYou ? " (you)" : ""}
      </strong>
      {person.isModerator ? <span className="mod-badge">MOD</span> : null}
      {person.kind === "claimed" ? (
        <span
          className="claimed-badge"
          title="Originally anonymous, then claimed by its author"
        >
          Claimed
        </span>
      ) : null}
    </>
  );
}
