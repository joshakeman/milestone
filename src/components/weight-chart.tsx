import { daysBetween, shiftDate } from "@/lib/domain";

export function WeightChart({
  rows,
  today,
  start,
  target,
}: {
  rows: Array<{ local_date: string; weight_lb: number | null }>;
  today: string;
  start: string;
  target: string;
}) {
  const from = shiftDate(today, -44);
  const points = rows
    .filter(
      (row): row is { local_date: string; weight_lb: number } =>
        row.weight_lb != null &&
        row.local_date >= from &&
        row.local_date <= today,
    )
    .sort((a, b) => a.local_date.localeCompare(b.local_date));
  if (points.length < 2)
    return <p className="empty">A trend chart appears after two weigh-ins.</p>;
  const reference = (date: string) =>
    200 -
    20 *
      Math.min(
        1,
        Math.max(0, daysBetween(start, date) / daysBetween(start, target)),
      );
  const values = points.flatMap((p) => [p.weight_lb, reference(p.local_date)]);
  const low = Math.floor(Math.min(...values) - 2);
  const high = Math.ceil(Math.max(...values) + 2);
  const x = (date: string) => 38 + (daysBetween(from, date) / 44) * 650;
  const y = (value: number) => 165 - ((value - low) / (high - low)) * 135;
  const line = (data: Array<{ date: string; value: number }>) =>
    data
      .map(
        (p, i) =>
          `${i ? "L" : "M"}${x(p.date).toFixed(1)},${y(p.value).toFixed(1)}`,
      )
      .join(" ");
  const means = points.map((point) => {
    const sample = points.filter(
      (p) =>
        p.local_date >= shiftDate(point.local_date, -6) &&
        p.local_date <= point.local_date,
    );
    return {
      date: point.local_date,
      value: sample.reduce((sum, p) => sum + p.weight_lb, 0) / sample.length,
    };
  });
  return (
    <div className="panel">
      <svg
        viewBox="0 0 710 205"
        role="img"
        aria-label="Recent weigh-ins, seven-day mean, and reference trajectory"
        style={{ width: "100%", height: "auto" }}
      >
        <line x1="38" y1="165" x2="690" y2="165" stroke="#a69e89" />
        <line x1="38" y1="30" x2="38" y2="165" stroke="#a69e89" />
        <text x="2" y="35" fill="#696b60" fontSize="12">
          {high}
        </text>
        <text x="2" y="165" fill="#696b60" fontSize="12">
          {low}
        </text>
        <path
          d={line([
            { date: from, value: reference(from) },
            { date: today, value: reference(today) },
          ])}
          stroke="#ad9253"
          strokeWidth="2"
          strokeDasharray="6 5"
          fill="none"
        />
        <path d={line(means)} stroke="#1d211f" strokeWidth="3" fill="none" />
        {points.map((p) => (
          <circle
            key={p.local_date}
            cx={x(p.local_date)}
            cy={y(p.weight_lb)}
            r="3"
            fill="#596f55"
          />
        ))}
        <text x="38" y="195" fill="#696b60" fontSize="12">
          {from}
        </text>
        <text x="620" y="195" fill="#696b60" fontSize="12">
          {today}
        </text>
      </svg>
      <p className="subtle">
        ● Actual weigh-ins · dark line: seven-day mean · dashed brass line:
        planning reference
      </p>
    </div>
  );
}
