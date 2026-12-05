import { loginAction } from "../actions";
import { PasswordField } from "./password-field";
import { AuthShell } from "./auth-shell";
import { Button, Field } from "../ui/components";

export default async function Login({ searchParams }: {
  searchParams: Promise<{ invalid?: string }>;
}) {
  const error = (await searchParams).invalid === "1";
  return <AuthShell>

      <h1>Welcome back</h1>
      <p>Sign in to manage your orders and supplier quotes.</p>
      <form action={loginAction}>
        <Field label="Email address" type="email" name="email" autoComplete="username" required maxLength={254} />
        <PasswordField />
        {error && <p role="alert">Email or password is incorrect.</p>}
        <Button type="submit">Sign in</Button>
      </form>
  </AuthShell>;
}
