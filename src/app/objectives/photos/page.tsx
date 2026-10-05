/* eslint-disable @next/next/no-img-element -- signed Storage URLs, not static assets */
import Link from "next/link";
import { DeletePhoto } from "@/components/delete-photo";
import { ObjectiveNav } from "@/components/objective-nav";
import { PhotoUploadForm } from "@/components/photo-upload-form";
import { requireCampaign } from "@/lib/data";
import { daysBetween, shortDate } from "@/lib/domain";

type Photo = {
  id: string;
  kind: string;
  local_date: string;
  pose: string | null;
  storage_path: string;
  notes: string;
};
const POSES = ["front", "side", "back", "other"];

export default async function PhotosPage({
  searchParams,
}: {
  searchParams: Promise<{ pose?: string; a?: string; b?: string }>;
}) {
  const { db, campaign, today } = await requireCampaign();
  const params = await searchParams;
  const result = await db
    .from("photos")
    .select("id,kind,local_date,pose,storage_path,notes")
    .eq("campaign_id", campaign.id)
    .order("local_date", { ascending: true })
    .order("created_at", { ascending: true });
  if (result.error) throw new Error(result.error.message);
  const photos = (result.data ?? []) as Photo[];
  const urls = new Map<string, string>();
  if (photos.length) {
    const signed = await db.storage.from("photos").createSignedUrls(
      photos.map((p) => p.storage_path),
      60 * 60,
    );
    for (const item of signed.data ?? [])
      if (item.path && item.signedUrl) urls.set(item.path, item.signedUrl);
  }
  const url = (photo?: Photo) =>
    photo ? urls.get(photo.storage_path) : undefined;

  const goal = photos.find((p) => p.kind === "goal");
  const progress = photos.filter((p) => p.kind === "progress");
  const posesTaken = POSES.filter((pose) =>
    progress.some((p) => p.pose === pose),
  );
  const pose = POSES.includes(params.pose ?? "")
    ? params.pose!
    : (posesTaken[0] ?? "front");
  const ofPose = progress.filter((p) => p.pose === pose);
  const first = ofPose.find((p) => p.id === params.a) ?? ofPose[0];
  const latest = ofPose.find((p) => p.id === params.b) ?? ofPose.at(-1);
  const lastTaken = progress.at(-1);
  const byDate = [...new Set(progress.map((p) => p.local_date))].reverse();

  return (
    <>
      <p className="eyebrow">Objective / visual record</p>
      <h1>PROGRESS PHOTOS</h1>
      <ObjectiveNav />

      <div className="grid two" style={{ alignItems: "start" }}>
        <section className="panel panel-dark goal-photo">
          <p className="eyebrow">The objective</p>
          <h2>GOAL</h2>
          {goal && url(goal) ? (
            <img src={url(goal)} alt="Goal" />
          ) : (
            <p className="subtle">
              Add your goal image to keep the target in view.
            </p>
          )}
        </section>
        <section>
          <div className="section-head">
            <h2>{goal ? "REPLACE GOAL" : "ADD GOAL"}</h2>
          </div>
          <PhotoUploadForm kind="goal" today={today} />
        </section>
      </div>

      <div className="section-head">
        <h2>COMPARE</h2>
        {lastTaken && (
          <span className="subtle">
            Last photo{" "}
            {daysBetween(lastTaken.local_date, today) === 0
              ? "today"
              : `${daysBetween(lastTaken.local_date, today)} days ago`}
          </span>
        )}
      </div>
      {ofPose.length ? (
        <>
          <nav className="button-row" aria-label="Pose">
            {posesTaken.map((p) => (
              <Link
                key={p}
                className={`button ${p === pose ? "button-gold" : "button-secondary"}`}
                href={`/objectives/photos?pose=${p}`}
              >
                {p}
              </Link>
            ))}
          </nav>
          <form method="get" className="compare-picker">
            <input type="hidden" name="pose" value={pose} />
            <label className="field">
              <span>Before</span>
              <select name="a" defaultValue={first?.id}>
                {ofPose.map((p) => (
                  <option key={p.id} value={p.id}>
                    {shortDate(p.local_date)}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>After</span>
              <select name="b" defaultValue={latest?.id}>
                {ofPose.map((p) => (
                  <option key={p.id} value={p.id}>
                    {shortDate(p.local_date)}
                  </option>
                ))}
              </select>
            </label>
            <button className="button button-secondary">Compare</button>
          </form>
          <div className="compare">
            {[first, latest].map((p, i) => (
              <figure key={i}>
                {url(p) && (
                  <img src={url(p)} alt={`${pose} ${p?.local_date}`} />
                )}
                <figcaption>
                  {i === 0 ? "Before" : "After"} ·{" "}
                  {p && shortDate(p.local_date)}
                </figcaption>
              </figure>
            ))}
          </div>
        </>
      ) : (
        <p className="empty">
          Take front, side and back photos in the same spot and light every two
          weeks or so. The comparison appears once you have one.
        </p>
      )}

      <div className="section-head">
        <h2>ADD PROGRESS PHOTO</h2>
      </div>
      <PhotoUploadForm kind="progress" today={today} />

      {byDate.length > 0 && (
        <>
          <div className="section-head">
            <h2>ALL PHOTOS</h2>
          </div>
          {byDate.map((day) => (
            <section key={day} className="photo-day">
              <h3>{shortDate(day)}</h3>
              <div className="photo-grid">
                {progress
                  .filter((p) => p.local_date === day)
                  .map((p) => (
                    <figure key={p.id}>
                      {url(p) && (
                        <a href={url(p)} target="_blank" rel="noreferrer">
                          <img
                            src={url(p)}
                            alt={`${p.pose ?? "photo"} ${day}`}
                          />
                        </a>
                      )}
                      <figcaption>
                        {p.pose}
                        <DeletePhoto id={p.id} />
                      </figcaption>
                    </figure>
                  ))}
              </div>
            </section>
          ))}
        </>
      )}
    </>
  );
}
