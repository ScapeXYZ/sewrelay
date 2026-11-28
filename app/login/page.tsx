import { loginAction } from "../actions";

export default async function Login({ searchParams }: {
  searchParams: Promise<{ invalid?: string }>;
}) {
  const error = (await searchParams).invalid === "1";
  return <main className="login-shell">
    <section className="login-card">
      <span className="brand">SewRelay<span>.</span></span>
      <p className="kicker">Local development</p>
      <h1>Owner sign in</h1>
      <form action={loginAction}>
        <label>Email address<input type="email" name="email" autoComplete="username" required maxLength={254} /></label>
        <label>Password<input type="password" name="password" autoComplete="current-password" required maxLength={256} /></label>
        {error && <p role="alert">Email or password is incorrect.</p>}
        <button className="primary" type="submit">Sign in</button>
      </form>
    </section>
  </main>;
}
