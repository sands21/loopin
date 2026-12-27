import { CategoryMark } from "@/app/components/community/CategoryMark";
import type { CommunityCategory, PublicPerson } from "@/lib/community-types";
import { loopArc, pointOnLoop, seatAngles } from "@/lib/loop-geometry";

/**
 * A conversation drawn as its own loop: filled dots are named people, hollow dots
 * are anonymous, and the coral dot is the open seat (absent once it is locked).
 */
export function LoopRing({
  people,
  total,
  category,
  locked = false,
  lit,
}: {
  people: PublicPerson[];
  total: number;
  category: CommunityCategory;
  locked?: boolean;
  /** When given, only these people stay bright. */
  lit?: string[];
}) {
  const sweep = Math.min(278, 60 + (people.length - 1) * 52);
  const start = 134 - sweep / 2;
  const angles =
    people.length > 1 ? seatAngles(people.length, start, sweep, sweep) : [134];
  const [openX, openY] = pointOnLoop(60, 47, -46);

  return (
    <svg
      className="loop-ring"
      viewBox="0 0 120 120"
      role="img"
      aria-label={`${total} ${total === 1 ? "person" : "people"} here${
        locked ? "" : ", one open seat"
      }`}
    >
      <circle className="loop-ring-free" cx="60" cy="60" r="47" />
      <path className="loop-ring-track" d={loopArc(60, 47, start, start + sweep)} />
      {people.map((person, index) => {
        const [x, y] = pointOnLoop(60, 47, angles[index]);
        const anonymous = person.kind === "anonymous";
        return (
          <circle
            key={index}
            className={`${anonymous ? "loop-ring-hollow" : "loop-ring-filled"} ${
              lit && !lit.includes(person.name) ? "loop-dim" : ""
            }`}
            cx={x}
            cy={y}
            r={anonymous ? 6.4 : 8.4}
          />
        );
      })}
      {locked ? null : (
        <circle className="open-seat" cx={openX} cy={openY} r="8.4" />
      )}
      <CategoryMark
        category={category}
        className="loop-ring-mark"
        x="40"
        y="40"
        width="40"
        height="40"
      />
    </svg>
  );
}
