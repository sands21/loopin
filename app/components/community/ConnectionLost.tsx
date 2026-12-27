import { loopArc, pointOnLoop } from "@/lib/loop-geometry";

export function ConnectionLost({ onRetry }: { onRetry: () => void }) {
  const [dotX, dotY] = pointOnLoop(240, 196, -46);
  return (
    <div className="boxes-page">
      <section className="connection-lost" role="alert">
        <svg viewBox="0 0 480 480" fill="none" aria-hidden="true">
          <path d={loopArc(240, 196, 8, 92)} />
          <path d={loopArc(240, 196, 142, 262)} />
          <circle cx={dotX} cy={dotY} r="36" className="open-seat" />
        </svg>
        <h1>We lost the connection</h1>
        <p>
          The conversations are not loading, and that is on our side. Give it a
          moment, then try again.
        </p>
        <button type="button" className="button" onClick={onRetry}>
          Try again
        </button>
      </section>
    </div>
  );
}
