import { redirect } from "next/navigation";

import { getSession } from "@/infrastructure/auth";
import { isOidcConfigured } from "@/infrastructure/oidc";

import { loginAction, oidcLoginAction } from "./actions";

export const metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const session = await getSession();
  if (session) redirect("/queue");
  const { error } = await searchParams;

  return (
    <main className="login-shell">
      <section className="login-story">
        <div>
          <div className="story-brand">
            <span className="story-mark" aria-hidden="true">
              A
            </span>
            <span>Anita Medical Systems</span>
          </div>
          <h1>Every service visit starts with a verified centre.</h1>
          <p>
            Review the evidence, resolve duplicates, and keep the centre master
            trustworthy before a ticket is raised against it.
          </p>
        </div>
        <div className="story-foot">Field service operations · Pune</div>
      </section>

      <section className="login-form-wrap">
        <div className="login-card">
          <h2>Sign in</h2>
          <p>Use the operations account issued to you.</p>
          {error ? (
            <div className="form-error" role="alert">
              {error}
            </div>
          ) : null}
          {isOidcConfigured() ? (
            <form action={oidcLoginAction}>
              <button className="btn btn-primary btn-block" type="submit">
                Sign in with identity provider
              </button>
            </form>
          ) : (
          <form action={loginAction}>
            <div className="field">
              <label htmlFor="phone">Phone number</label>
              <input
                id="phone"
                name="phone"
                type="tel"
                autoComplete="tel"
                placeholder="+91 98123 45678"
                required
              />
            </div>
            <div className="field">
              <label htmlFor="password">Password</label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
              />
            </div>
            <button className="btn btn-primary btn-block" type="submit">
              Sign in
            </button>
          </form>
          )}
        </div>
      </section>
    </main>
  );
}
