import { cookies } from "next/headers";
import type { createClient } from "@/lib/supabase/server";

// The public demo signs everyone in to one read-only account. The database
// refuses its writes (supabase/migrations/202701010001_read_only_accounts.sql);
// this cookie only changes what the interface shows.
const DEMO_COOKIE = "milestone_demo";

export function demoCredentials() {
  const email = process.env.DEMO_EMAIL;
  const password = process.env.DEMO_PASSWORD;
  return email && password ? { email, password } : null;
}

export async function isDemoSession() {
  return (await cookies()).get(DEMO_COOKIE)?.value === "1";
}

// Call after signing in, from a Server Function or Route Handler.
export async function rememberReadOnly(
  db: Awaited<ReturnType<typeof createClient>>,
) {
  const { data } = await db.rpc("is_read_only");
  const store = await cookies();
  if (data === true)
    store.set(DEMO_COOKIE, "1", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
    });
  else store.delete(DEMO_COOKIE);
}

export async function forgetReadOnly() {
  (await cookies()).delete(DEMO_COOKIE);
}
