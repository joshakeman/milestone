# CAMPAIGN HQ

A private, mobile-first command center for the campaign ending October 4, 2026. The app records daily check-ins, weekly training orders, performed workouts, runs, strength benchmarks, and campaign notes. It uses Next.js and Supabase Postgres/Auth.

## Run locally

1. Install Node.js 20.9 or newer and run `npm ci`.
2. Create a Supabase project. In Authentication settings, disable public email signup. Create the owner's email/password account in the Supabase dashboard.
3. Apply every file in `supabase/migrations/` in order to that project's database using the Supabase SQL Editor or CLI. This creates the tables, checks, indexes, and row-level access policies.
4. Copy `.env.example` to `.env.local` and enter the project URL and publishable/anon key. These values identify the project; do not put a service-role key in a `NEXT_PUBLIC_` variable.
5. Run `npm run dev` and open `http://localhost:3000`. Sign in with the owner account. The first sign-in creates the campaign with the confirmed January 5, 2026 start and October 4, 2026 target.

If environment values are absent, the app shows a setup page. It does not simulate saved campaign data.

## Everyday use

- **Check-In:** enter any available daily fields and save. Open an earlier date to correct it. Blank answers remain unrecorded. A check-in can be saved partially.
- **Programs:** import a whole training program from a JSON file (Training → Programs; format in `docs/PROGRAM_FORMAT.md`). Each day's workout shows on HQ, ready to record.
- **Training:** add standing weekly orders, then record dated sessions from them. Lifting rows capture exercise, sets, reps, and weight. Run distance and duration are logged in Running; a strength benchmark is recorded separately from an ordinary lifting session.
- **Objectives:** see weight trend/status, lift benchmarks, and campaign running totals. The weight reference is a planning line and requires recent data before a course label appears.
- **Log:** review records and add field notes or milestones.
- **Settings:** change Daily Order thresholds or activate/deactivate known orders. Changes apply from the current date; older dates use their historical rules.

## Deploy privately

Deploy the repo to Vercel and set the same environment variables (Supabase, plus `STRAVA_CLIENT_ID` and `STRAVA_CLIENT_SECRET` for Strava sync). Apply the migration to Supabase before first use. Restrict Supabase Auth to the owner account and confirm database row-level policies with a second test account before relying on production. Configure a separate, recurring database backup with at least 30 days of retention and verify restoration to a disposable database. Deployment and backup verification have not yet been performed.

Keep `.env.local`, database dumps, and personal data out of Git. A pre-migration backup is required for later schema changes.

## Checks

Run `npm run build`, `npm run lint`, and `npm test`.
