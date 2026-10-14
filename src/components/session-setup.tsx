import Link from "next/link";

// How to send focus time from the Session timer app (Mac and iPhone): Session
// runs a Shortcut named session_end with the finished session's details.
export function SessionSetup({
  endpoint,
  hasKey,
  goalKey,
}: {
  endpoint: string;
  hasKey: boolean;
  goalKey: string;
}) {
  return (
    <section className="panel" id="session" style={{ marginTop: 24 }}>
      <p className="eyebrow">Automatic hours</p>
      <h2>SEND FOCUS TIME FROM SESSION</h2>
      <p>
        The Session timer app (Mac and iPhone) runs a Shortcut each time a focus
        session ends. That Shortcut adds the time here. Use the same personal
        key as nutrition{" "}
        {hasKey ? (
          "(you already have one)"
        ) : (
          <>
            (create one in{" "}
            <Link className="mini-link" href="/settings#health">
              Settings
            </Link>
            )
          </>
        )}
        .
      </p>
      <details className="shortcut-steps">
        <summary>Set up the Shortcut (about 5 minutes)</summary>
        <ol>
          <li>
            In the Shortcuts app, make a new shortcut named exactly{" "}
            <code>session_end</code>. It syncs to your Mac and iPhone through
            iCloud.
          </li>
          <li>
            Add <strong>Get Dictionary from Input</strong> (Shortcut Input).
          </li>
          <li>
            Add <strong>Get Value for Key</strong> four times, reading{" "}
            <code>passed_second</code>, <code>start_date</code>,{" "}
            <code>end_date</code> and <code>title</code> from the dictionary.
          </li>
          <li>
            Add <strong>Get Contents of URL</strong>:
            <ul>
              <li>
                URL <code>{endpoint}</code>, Method <strong>POST</strong>
              </li>
              <li>
                Header <code>Authorization</code> = <code>Bearer YOUR_KEY</code>
              </li>
              <li>
                Request Body <strong>JSON</strong>: <code>goal</code> (Text){" "}
                <code>{goalKey}</code>, <code>seconds</code> (Number) the
                passed_second value, <code>date</code> (Text) end_date,{" "}
                <code>id</code> (Text) start_date, <code>note</code> (Text)
                title
              </li>
            </ul>
          </li>
          <li>
            In Session: <strong>Settings → Automation</strong>, turn on{" "}
            <code>session_end</code>. Finish a short session to test it; it
            should appear above as a Shortcut entry.
          </li>
        </ol>
        <p className="subtle">
          If both your Mac and iPhone run the Shortcut for the same session, it
          still counts once, because the start time identifies the session.
          Sessions under a minute are ignored. Any other timer or app can send
          to the same address with <code>minutes</code> or <code>hours</code>{" "}
          instead of <code>seconds</code>.
        </p>
      </details>
    </section>
  );
}
