import Link from "next/link";
import { endProgram } from "@/app/actions";
import { ProgramImportForm } from "@/components/program-import-form";
import { getMaxes, requireCampaign } from "@/lib/data";
import { ProgramSettingsForm } from "@/components/program-settings-form";
import {
  formatAssistanceText,
  roundToPlate,
  type LiftTarget,
} from "@/lib/program";
import { shortDate } from "@/lib/domain";
import { WriteButton } from "@/components/demo-lock";

export default async function ProgramPage() {
  const { db, campaign, today } = await requireCampaign();
  const [programs, workouts, maxes] = await Promise.all([
    db
      .from("programs")
      .select(
        "id,name,description,start_date,archived_at,created_at,training_maxes,assistance",
      )
      .eq("campaign_id", campaign.id)
      .order("created_at", { ascending: false }),
    db
      .from("planned_workouts")
      .select("program_id,local_date,slot")
      .eq("campaign_id", campaign.id)
      .order("local_date")
      .limit(5000),
    getMaxes(campaign.id, db),
  ]);
  if (programs.error || workouts.error)
    throw new Error(programs.error?.message ?? workouts.error?.message);
  const stats = new Map<
    string,
    { total: number; remaining: number; last: string; slots: Set<string> }
  >();
  for (const w of workouts.data ?? []) {
    const s = stats.get(w.program_id) ?? {
      total: 0,
      remaining: 0,
      last: "",
      slots: new Set<string>(),
    };
    if (w.slot) s.slots.add(w.slot);
    s.total += 1;
    if (w.local_date >= today) s.remaining += 1;
    s.last = w.local_date;
    stats.set(w.program_id, s);
  }
  const active = (programs.data ?? []).filter((p) => !p.archived_at);
  const suggested = Object.fromEntries(
    maxes.map((m) => [m.key, roundToPlate(m.value * 0.9)]),
  );
  const ended = (programs.data ?? []).filter((p) => p.archived_at);
  return (
    <>
      <p className="eyebrow">Training / programs</p>
      <h1>TRAINING PROGRAMS</h1>
      <p className="deck">
        Import a full program once. Each day&apos;s workout then appears on
        Today and in the training schedule, ready to record.
      </p>
      <p>
        <Link href="/training">← Back to training</Link>
      </p>
      <div className="section-head">
        <h2>ACTIVE PROGRAMS</h2>
      </div>
      {active.length ? (
        <ul className="log-list panel">
          {active.map((p) => {
            const s = stats.get(p.id);
            return (
              <li key={p.id}>
                <div>
                  <strong>{p.name}</strong>
                  <p>
                    From {shortDate(p.start_date)}
                    {s?.last ? ` to ${shortDate(s.last)}` : ""} ·{" "}
                    {s?.remaining ?? 0} of {s?.total ?? 0} workouts ahead
                  </p>
                  {p.description && <p>{p.description}</p>}
                  <details className="program-settings">
                    <summary>Training maxes and assistance</summary>
                    <ProgramSettingsForm
                      id={p.id}
                      trainingMaxes={p.training_maxes ?? {}}
                      suggested={suggested}
                      slots={[
                        ...new Set([
                          ...Object.keys(p.assistance ?? {}),
                          ...(s?.slots ?? []),
                        ]),
                      ].map((slot) => ({
                        slot,
                        text: formatAssistanceText(
                          (
                            (p.assistance ?? {}) as Record<string, LiftTarget[]>
                          )[slot] ?? [],
                        ),
                      }))}
                    />
                  </details>
                </div>
                <form action={endProgram}>
                  <input type="hidden" name="id" value={p.id} />
                  <WriteButton className="button button-secondary">
                    End program
                  </WriteButton>
                </form>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="empty">
          No program yet. Design one with Claude, then import the file below.
        </p>
      )}
      <div className="section-head">
        <h2>MAXES IN USE</h2>
        <Link href="/objectives/strength">Update a max →</Link>
      </div>
      <div className="panel">
        <p className="subtle">
          Percentage-based lifts are worked out from these, rounded to 5 lb.
          Record a new estimated or tested max on the Strength page and every
          future workout updates.
        </p>
        <ul className="log-list">
          {maxes.map((m) => (
            <li key={m.key}>
              <div>
                <strong>{m.name}</strong>
                <p>{m.source}</p>
              </div>
              <strong>{m.value} lb</strong>
            </li>
          ))}
        </ul>
      </div>
      <div className="section-head">
        <h2>IMPORT A PROGRAM</h2>
        <a href="/program-example.json" download>
          Example file →
        </a>
      </div>
      <ProgramImportForm />
      <p className="subtle">
        Ending a program removes its workouts from today onward. Past workouts
        and anything you recorded stay. You can run a lifting program and a
        running program side by side.
      </p>
      {ended.length > 0 && (
        <>
          <div className="section-head">
            <h2>ENDED</h2>
          </div>
          <ul className="log-list">
            {ended.map((p) => (
              <li key={p.id}>
                <div>
                  <strong>{p.name}</strong>
                  <p>
                    Started {shortDate(p.start_date)} · ended{" "}
                    {shortDate(p.archived_at!.slice(0, 10))}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
