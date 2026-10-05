export default function SetupPage() {
  return (
    <>
      <p className="eyebrow">System setup</p>
      <h1>CONNECT THE ARCHIVE</h1>
      <div className="panel panel-gold">
        <h2>Database connection required</h2>
        <p>
          Set <code>NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
          <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> in <code>.env.local</code>,
          apply the SQL migration, and create your private account in Supabase
          Auth.
        </p>
        <p>
          The app will then save campaign records to your own database. See the
          README for exact steps.
        </p>
      </div>
    </>
  );
}
