import Link from "next/link";
export function ObjectiveNav() {
  return (
    <nav
      className="button-row"
      aria-label="Objectives"
      style={{ margin: "18px 0 26px" }}
    >
      <Link className="button button-secondary" href="/objectives/weight">
        Weight
      </Link>
      <Link className="button button-secondary" href="/objectives/strength">
        Strength
      </Link>
      <Link className="button button-secondary" href="/objectives/running">
        Running
      </Link>
      <Link className="button button-secondary" href="/objectives/photos">
        Photos
      </Link>
    </nav>
  );
}
