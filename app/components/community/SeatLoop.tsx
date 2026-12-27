import type { ReactNode } from "react";

import { CategoryMark } from "@/app/components/community/CategoryMark";
import { getCategoryDefinition } from "@/lib/community-categories";
import type { CommunityCategory } from "@/lib/community-types";
import { loopArc, pointOnLoop, seatAngles } from "@/lib/loop-geometry";

export type LoopSeat = {
  key: string;
  /** Hollow means anonymous, or you. Tint means a conversation, in its colour. */
  look: "named" | "hollow" | "tint";
  text?: string;
  category?: CommunityCategory;
  dimmed?: boolean;
};

/** The large loop on Search, Activity and Profile, with room for something inside. */
export function SeatLoop({
  seats,
  label,
  lens = false,
  open = true,
  children,
}: {
  seats: LoopSeat[];
  /** What it shows, for people who cannot see it. Leave out when the text says it. */
  label?: string;
  /** Always drawn as a whole ring, whatever sits on it. */
  lens?: boolean;
  open?: boolean;
  children?: ReactNode;
}) {
  const angles = lens
    ? seatAngles(seats.length, 20, 228, 44)
    : seatAngles(seats.length, 0, 268, 67);
  const [from, to] = lens ? [-6, 262] : [0, Math.max(30, angles.at(-1) ?? 0)];
  const [openX, openY] = pointOnLoop(200, 168, -48);
  return (
    <div className="seat-loop">
      <svg
        viewBox="0 0 400 400"
        role={label ? "img" : undefined}
        aria-label={label}
        aria-hidden={label ? undefined : true}
      >
        <circle className="loop-ring-free" cx="200" cy="200" r="168" />
        {seats.length || lens ? (
          <path className="seat-loop-track" d={loopArc(200, 168, from, to)} />
        ) : null}
        {seats.map((seat, index) => {
          const [x, y] = pointOnLoop(200, 168, angles[index]);
          const tone =
            seat.look === "tint" && seat.category
              ? `tone-${getCategoryDefinition(seat.category).tone}`
              : "";
          return (
            <g
              key={seat.key}
              className={`loop-seat loop-seat-${seat.look} ${tone} ${
                seat.dimmed ? "loop-dim" : ""
              }`}
              style={{ transform: `translate(${x}px, ${y}px)` }}
            >
              <circle r="26" />
              {seat.category && !seat.text ? (
                <CategoryMark
                  category={seat.category}
                  x="-16"
                  y="-16"
                  width="32"
                  height="32"
                />
              ) : (
                <text y={seat.text === "You" ? 6 : 8}>{seat.text}</text>
              )}
            </g>
          );
        })}
        {open ? <circle className="open-seat" cx={openX} cy={openY} r="27" /> : null}
      </svg>
      {children ? <div className="seat-loop-centre">{children}</div> : null}
    </div>
  );
}
