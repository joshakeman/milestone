"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { scoreColor, shortDate, type CampaignDay } from "@/lib/domain";

const WEEKDAYS = ["Mon", "", "Wed", "", "Fri", "", "Sun"];

function weekdayIndex(date: string) {
  return (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7; // Mon = 0
}

export function CampaignGrid({
  days,
  today,
}: {
  days: CampaignDay[];
  today: string;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  // Keep today in view when the grid is wider than the screen.
  useEffect(() => {
    const el = scroller.current;
    const cell = el?.querySelector<HTMLElement>("[data-today]");
    if (el && cell)
      el.scrollLeft = Math.max(0, cell.offsetLeft - el.clientWidth * 0.6);
  }, []);

  const lead = days.length ? weekdayIndex(days[0].date) : 0;
  const cells: Array<CampaignDay | null> = [...Array(lead).fill(null), ...days];
  const weeks = Math.ceil(cells.length / 7);
  const months: Array<{ week: number; label: string }> = [];
  for (let w = 0; w < weeks; w++) {
    const first = cells.slice(w * 7, w * 7 + 7).find(Boolean);
    if (!first) continue;
    const label = new Date(`${first.date}T12:00:00Z`).toLocaleString("en-US", {
      month: "short",
      timeZone: "UTC",
    });
    if (months.at(-1)?.label !== label) months.push({ week: w, label });
  }
  // A label needs about three columns. When a month gets fewer (a campaign
  // starting late in the month), leave it unlabelled so names don't overlap.
  const labels = months.filter(
    (m, i) => i === months.length - 1 || months[i + 1].week - m.week >= 3,
  );

  return (
    <div className="campaign-grid">
      <div className="grid-scroll" ref={scroller}>
        <div
          className="grid-months"
          style={{ gridTemplateColumns: `repeat(${weeks}, var(--cell))` }}
        >
          {labels.map((m) => (
            <span key={m.week} style={{ gridColumn: m.week + 1 }}>
              {m.label}
            </span>
          ))}
        </div>
        <div className="grid-body">
          <div className="grid-weekdays">
            {WEEKDAYS.map((d, i) => (
              <span key={i}>{d}</span>
            ))}
          </div>
          <div
            className="grid-cells"
            style={{ gridTemplateColumns: `repeat(${weeks}, var(--cell))` }}
          >
            {cells.map((day, i) => {
              if (!day) return <span key={i} className="cell cell-blank" />;
              const isToday = day.date === today;
              const label = day.future
                ? shortDate(day.date)
                : day.score == null
                  ? `${shortDate(day.date)}: no check-in`
                  : `${shortDate(day.date)}: ${day.met} of ${day.total} goals (${Math.round(day.score * 100)}%)`;
              const className = `cell ${day.future ? "cell-future" : day.score == null ? "cell-empty" : ""}`;
              const style =
                day.score != null
                  ? { background: scoreColor(day.score) }
                  : undefined;
              return day.future ? (
                <span key={i} className={className} title={label} />
              ) : (
                <Link
                  key={i}
                  href={`/check-in?date=${day.date}`}
                  className={className}
                  style={style}
                  title={label}
                  aria-label={label}
                  data-today={isToday ? "" : undefined}
                />
              );
            })}
          </div>
        </div>
      </div>
      <div className="grid-legend">
        <span>No check-in</span>
        <span className="cell cell-empty" />
        <span style={{ marginLeft: 10 }}>0%</span>
        {[0, 0.25, 0.5, 0.75, 1].map((s) => (
          <span
            key={s}
            className="cell"
            style={{ background: scoreColor(s) }}
          />
        ))}
        <span>100%</span>
      </div>
    </div>
  );
}
