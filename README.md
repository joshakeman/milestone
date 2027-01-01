# Milestone

Milestone is a mobile-first tracker for one long goal with a target date, such as getting in shape over nine months. Each day gets a quick check-in against daily goals; training, runs, strength benchmarks, long-term totals and notes build up around it, and the home screen shows where things stand.

Built with Next.js (App Router, Server Actions), TypeScript and Supabase (Postgres, Auth, Storage).

**Live demo:** sign in with **Open the demo** on the sign-in page, or go straight to `/demo`. It shows about ten weeks of made-up data and is read-only.

## How it works

- **Every record belongs to a user.** Row-level security policies in Postgres only let people read and write rows in their own campaign, so accounts never see each other's data, whatever the client sends.
- **Goals are versioned by date.** Changing a target or renaming a goal applies from that day on; earlier days keep being scored against the rules that applied then.
- **Read-only accounts are enforced by the database.** Accounts listed in `read_only_users` are refused every write by triggers, including writes through Storage and the security-definer ingest functions, and can't change their password or email. See `supabase/migrations/202701010001_read_only_accounts.sql`.
- **Optional integrations:** an iPhone Shortcut can send nutrition, weight and timer hours (authenticated by a personal key stored only as a hash); planned runs can be sent to a Garmin watch through Intervals.icu; runs can be imported from Strava.

## Everyday use

- **HQ:** today's training and daily goals, the campaign grid, and progress toward each objective.
- **Check-In:** enter any of the day's answers and save. Open an earlier date to correct it. Blank answers stay unrecorded.
- **Training:** a standing weekly schedule, recorded sessions with sets, reps and weight, runs and strength benchmarks. Whole programs can be imported from a JSON file (format in `docs/PROGRAM_FORMAT.md`).
- **Objectives:** weight trend, running totals and paces, strength, streaks, well-being, ratings, progress photos and long-term goals.
- **Log:** every record in date order, plus notes and milestones.
- **Settings:** add, rename, re-target or drop daily goals, connect integrations, and download all data as JSON.

## Run locally

1. Install Node.js 20.9 or newer and run `npm ci`.
2. Create a Supabase project. In Authentication settings, turn off new signups and add your account under Users.
3. Run every file in `supabase/migrations/` in order in the Supabase SQL Editor (or with the Supabase CLI).
4. Copy `.env.example` to `.env.local` and enter the project URL and publishable (anon) key. Never put a service-role key in a `NEXT_PUBLIC_` variable.
5. Run `npm run dev` and open `http://localhost:3000`. The first sign-in creates a campaign that starts that day and runs 39 weeks.

If the Supabase values are missing, the app shows a setup page.

## Set up the demo

1. Create a new Supabase project.
2. In Authentication → Users, add `demo@example.com` with a password (tick auto-confirm). In Authentication → Sign In / Providers, turn off new signups.
3. Paste `supabase/demo/setup.sql` into the SQL Editor and run it. It creates the schema, makes the demo account read-only, fills in sample data ending today, and schedules a daily refresh with pg_cron so the data stays current. `select public.reset_demo_data();` refreshes it by hand.
4. Deploy (for example on Netlify) with `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `DEMO_EMAIL` and `DEMO_PASSWORD`.

`setup.sql` is generated from the migrations and `supabase/demo/seed.sql`; run `scripts/build-demo-sql.sh` after changing either.

## Checks

Run `npm run build`, `npm run lint` and `npm test`. End-to-end tests (`npm run e2e`) need a Supabase project with a test account.

Keep `.env.local`, database dumps and personal data out of Git.
