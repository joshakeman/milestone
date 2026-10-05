import { targetRows, type LiftTarget } from "@/lib/program";

export function WorkoutTargets({ targets }: { targets: LiftTarget[] }) {
  return (
    <ul className="target-list">
      {targetRows(targets).map((row, i) => (
        <li key={i}>
          <strong>{row.exercise}</strong>
          <span> · {row.detail}</span>
          {row.note && <span className="target-note"> · {row.note}</span>}
        </li>
      ))}
    </ul>
  );
}
