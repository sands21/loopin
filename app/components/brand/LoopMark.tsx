import type { SVGProps } from "react";

export function LoopMark({
  className,
  accent = true,
  ...props
}: SVGProps<SVGSVGElement> & { accent?: boolean }) {
  return (
    <svg
      className={className}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      {...props}
    >
      <circle
        cx="16"
        cy="16"
        r="10.5"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray="50 17"
        transform="rotate(-34 16 16)"
      />
      {accent ? <circle cx="25.5" cy="7.3" r="2.7" className="loop-mark-dot" /> : null}
    </svg>
  );
}
