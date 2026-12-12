import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ApiError, errorMessage } from "../../api/client";
import { Artwork } from "../../components/Artwork";
import { Brand } from "../../components/Brand";
import { useSession } from "./session";

export function AuthPage({ registering = false }: { registering?: boolean }) {
  const { signIn, register } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const navigation = location.state as { notice?: string; email?: string; from?: string } | null;
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<{ message: string; fields?: Record<string, string[]> }>();
  const title = registering ? "Create account" : "Sign in";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const email = String(values.get("email") ?? "");
    const password = String(values.get("password") ?? "");
    setBusy(true);
    setFailure(undefined);
    try {
      if (registering) {
        await register({ email, password });
        navigate("/sign-in", { replace: true, state: { notice: "Account created. Sign in to get started.", email, from: navigation?.from } });
      } else {
        await signIn({ email, password });
        navigate(navigation?.from ?? "/", { replace: true });
      }
    } catch (error) {
      setFailure({ message: errorMessage(error), fields: error instanceof ApiError ? error.details : undefined });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-layout">
      <section className="auth-content">
        <Brand />
        <div className="auth-form">
          <h1>{title}</h1>
          <p className="muted">{registering ? "Get tickets and manage your bookings in one place." : "Browse events and keep track of your tickets."}</p>
          {navigation?.notice && !registering && <p className="inline-success" role="status">{navigation.notice}</p>}
          <form className="form-stack" onSubmit={submit}>
            {failure && <p className="inline-error" role="alert">{failure.message}</p>}
            <div className="field">
              <label htmlFor="auth-email">Email</label>
              <input id="auth-email" name="email" type="email" required autoComplete="email" defaultValue={navigation?.email} aria-invalid={Boolean(failure?.fields?.email)} aria-describedby={failure?.fields?.email ? "auth-email-error" : undefined} />
              {failure?.fields?.email && <small id="auth-email-error" className="field-error">{failure.fields.email[0]}</small>}
            </div>
            <div className="field">
              <label htmlFor="auth-password">Password</label>
              <input id="auth-password" name="password" type="password" required minLength={registering ? 15 : undefined}
                autoComplete={registering ? "new-password" : "current-password"} aria-invalid={Boolean(failure?.fields?.password)}
                aria-describedby={failure?.fields?.password ? "auth-password-error" : registering ? "password-hint" : undefined} />
              {failure?.fields?.password
                ? <small id="auth-password-error" className="field-error">{failure.fields.password[0]}</small>
                : registering && <small id="password-hint">Use at least 15 characters. Spaces and symbols are welcome.</small>}
            </div>
            <button type="submit" className="button button--primary button--wide" disabled={busy}>
              {busy ? registering ? "Creating account…" : "Signing in…" : title}
            </button>
          </form>
          <p className="auth-switch">{registering ? "Already have an account?" : "New to Weekend?"}{" "}
            <Link to={registering ? "/sign-in" : "/register"} state={{ from: navigation?.from }}>
              {registering ? "Sign in" : "Create an account"}
            </Link>
          </p>
        </div>
      </section>
      <div className="auth-art" aria-hidden="true"><Artwork category="HERO" /></div>
    </main>
  );
}
