import { loginAction } from "../actions";
import { brand } from "../brand";
import { Button, Card, Field } from "../ui/components";

export default async function Login({ searchParams }: {
  searchParams: Promise<{ invalid?: string }>;
}) {
  const error = (await searchParams).invalid === "1";
  return <main className="login-shell">
    <Card className="login-card">
      <span className="brand">{brand.name}<span aria-hidden="true">.</span></span>
      <p className="kicker">{brand.tagline}</p>
      <h1>Owner sign in</h1>
      <form action={loginAction}>
        <Field label="Email address" type="email" name="email" autoComplete="username" required maxLength={254} />
        <Field label="Password" type="password" name="password" autoComplete="current-password" required maxLength={256} />
        {error && <p role="alert">Email or password is incorrect.</p>}
        <Button type="submit">Sign in</Button>
      </form>
    </Card>
  </main>;
}
