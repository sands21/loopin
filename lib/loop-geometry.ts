/** A point on a circle centred at (c, c). Degrees run clockwise from 3 o'clock. */
export function pointOnLoop(
  c: number,
  r: number,
  degrees: number,
): [number, number] {
  const angle = (degrees * Math.PI) / 180;
  // Rounded so server and browser print the same digits.
  return [
    Number((c + r * Math.cos(angle)).toFixed(1)),
    Number((c + r * Math.sin(angle)).toFixed(1)),
  ];
}

export function loopArc(c: number, r: number, from: number, to: number) {
  const [x1, y1] = pointOnLoop(c, r, from);
  const [x2, y2] = pointOnLoop(c, r, to);
  return `M${x1} ${y1}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x2} ${y2}`;
}

/** Even seats from `start`, no further apart than `widest`, within `sweep`. */
export function seatAngles(
  count: number,
  start: number,
  sweep: number,
  widest: number,
) {
  const step = count > 1 ? Math.min(widest, sweep / (count - 1)) : 0;
  return Array.from({ length: count }, (_, index) => start + index * step);
}
