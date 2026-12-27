import { CategoryMark } from "@/app/components/community/CategoryMark";
import type { CommunityCategory } from "@/lib/community-types";
import { loopArc, pointOnLoop } from "@/lib/loop-geometry";

/** The new conversation's loop: the open seat moves on once you take yours. */
export function StartLoop({
  category,
  seat,
  anonymous,
}: {
  category: CommunityCategory | null;
  seat: string | null;
  anonymous: boolean;
}) {
  const [openX, openY] = pointOnLoop(200, 168, 134);
  const [seatX, seatY] = pointOnLoop(50, 42, 134);
  return (
    <div className="start-loop" data-seated={Boolean(seat)} aria-hidden="true">
      <svg viewBox="0 0 400 400">
        <circle className="loop-ring-free" cx="200" cy="200" r="168" />
        <path className="start-loop-track" d={loopArc(200, 168, 110, 158)} />
        <circle className="start-loop-open" cx={openX} cy={openY} r="25" />
      </svg>
      {category ? <CategoryMark category={category} /> : null}
      {seat ? (
        <span
          className={`voice-seat voice-0 ${anonymous ? "anonymous" : ""}`}
          style={{ left: `${seatX}%`, top: `${seatY}%` }}
        >
          {seat}
        </span>
      ) : null}
    </div>
  );
}
