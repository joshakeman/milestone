import { DemoForm, LoginForm } from "@/components/login-form";
import { demoCredentials } from "@/lib/demo";

export default function LoginPage() {
  const demo = demoCredentials() != null;
  return (
    <div style={{ maxWidth: 510, margin: "35px auto" }}>
      <p className="eyebrow">Milestone</p>
      <h1>WELCOME BACK</h1>
      <p className="deck">
        Daily check-ins, training and long-term goals, tracked toward one target
        date.
      </p>
      {demo && <DemoForm />}
      <LoginForm />
    </div>
  );
}
