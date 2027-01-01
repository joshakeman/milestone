import { redirect } from "next/navigation";
import { createClient, isConfigured } from "@/lib/supabase/server";
import { demoCredentials, rememberReadOnly } from "@/lib/demo";

// A shareable link that opens the app signed in to the read-only demo.
export async function GET() {
  const credentials = demoCredentials();
  if (!isConfigured() || !credentials) redirect("/login");
  const db = await createClient();
  const { error } = await db.auth.signInWithPassword(credentials);
  if (error) redirect("/login");
  await rememberReadOnly(db);
  redirect("/");
}
