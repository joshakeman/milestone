import { shortDate, type wellbeingSeries } from "@/lib/domain";

type Point = ReturnType<typeof wellbeingSeries>[number];

// Dots for each day's score and a line for the 7-day average.
export function WellbeingChart({ points }: { points: Point[] }) {
  const width = 600;
  const height = 300;
  const pad = { top: 16, right: 18, bottom: 40, left: 40 };
  const n = Math.max(points.length - 1, 1);
  const x = (i: number) => pad.left + (i / n) * (width - pad.left - pad.right);
  const y = (v: number) =>
    pad.top + ((10 - v) / 9) * (height - pad.top - pad.bottom);
  const segments: string[] = [];
  let current = "";
  points.forEach((p, i) => {
    if (p.average == null) {
      if (current) segments.push(current);
      current = "";
      return;
    }
    current += `${current ? "L" : "M"}${x(i).toFixed(1)},${y(p.average).toFixed(1)}`;
  });
  if (current) segments.push(current);
  const labelEvery = Math.max(1, Math.ceil(points.length / 6));
  const scored = points.filter((p) => p.value != null);
  const latest = scored.at(-1);
  return (
    <figure style={{ margin: 0 }}>
      <svg
        className="wellbeing-chart"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={
          latest
            ? `Well-being over time. Latest ${latest.value} on ${shortDate(latest.date)}; 7-day average ${latest.average?.toFixed(1)}.`
            : "Well-being over time. No scores yet."
        }
      >
        {[1, 4, 7, 10].map((v) => (
          <g key={v}>
            <line
              x1={pad.left}
              x2={width - pad.right}
              y1={y(v)}
              y2={y(v)}
              stroke="var(--line)"
              strokeDasharray={v === 10 || v === 1 ? undefined : "3 4"}
              strokeWidth="1"
            />
            <text
              x={pad.left - 8}
              y={y(v) + 4}
              textAnchor="end"
              fontSize="18"
              fill="var(--muted)"
            >
              {v}
            </text>
          </g>
        ))}
        {points.map((p, i) =>
          i % labelEvery === 0 ? (
            <text
              key={p.date}
              x={x(i)}
              y={height - 10}
              textAnchor="middle"
              fontSize="18"
              fill="var(--muted)"
            >
              {shortDate(p.date).replace(/, \d{4}$/, "")}
            </text>
          ) : null,
        )}
        {segments.map((d, i) => (
          <path
            key={i}
            d={d}
            fill="none"
            stroke="var(--gold)"
            strokeWidth="4"
            strokeLinejoin="round"
          />
        ))}
        {points.map((p, i) =>
          p.value == null ? null : (
            <circle
              key={p.date}
              cx={x(i)}
              cy={y(p.value)}
              r="7"
              fill="var(--ink)"
            >
              <title>{`${shortDate(p.date)}: ${p.value}/10`}</title>
            </circle>
          ),
        )}
      </svg>
      <figcaption className="subtle">
        Dots are daily scores; the gold line is the 7-day average.
      </figcaption>
    </figure>
  );
}
