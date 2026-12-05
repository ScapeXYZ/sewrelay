import Link from "next/link";
import { AuthShell } from "../../login/auth-shell";
import { PasswordField } from "../../login/password-field";
import { loginAction } from "../../actions";
import { Button, Field } from "../../ui/components";

export default async function JudgeLogin({searchParams}:{
  searchParams:Promise<{invalid?:string;limited?:string}>;
}) {
  const query=await searchParams;
  return <AuthShell judge>
        <h1>Judge sign in</h1>
        <p>Read-only access to synthetic procurement examples. Use the login provided by the project owner.</p>
        <form action={loginAction}>
          <input type="hidden" name="workspace" value="judge" />
          <Field label="Email address" type="email" name="email" autoComplete="username" required maxLength={254} />
          <PasswordField />
          {query.limited==="1" ? <p role="alert">Too many sign-in attempts. Try again after five minutes.</p> :
            query.invalid==="1" && <p role="alert">Email or password is incorrect.</p>}
          <Button type="submit">Sign in</Button>
        </form>
        <Link href="/login">Owner sign in</Link>
  </AuthShell>;
}
