import Link from "next/link";
import { JudgeHeader } from "../header";
import { loginAction } from "../../actions";
import { Button, Card, Field } from "../../ui/components";

export default async function JudgeLogin({searchParams}:{
  searchParams:Promise<{invalid?:string;limited?:string}>;
}) {
  const query=await searchParams;
  return <>
    <JudgeHeader />
    <main id="judge-content" className="login-shell" tabIndex={-1}>
      <Card className="login-card">
        <h1>Judge sign in</h1>
        <p>Read-only access to synthetic procurement examples. Use the login provided by the project owner.</p>
        <form action={loginAction}>
          <input type="hidden" name="workspace" value="judge" />
          <Field label="Email address" type="email" name="email" autoComplete="username" required maxLength={254} />
          <Field label="Password" type="password" name="password" autoComplete="current-password" required maxLength={256} />
          {query.limited==="1" ? <p role="alert">Too many sign-in attempts. Try again after five minutes.</p> :
            query.invalid==="1" && <p role="alert">Email or password is incorrect.</p>}
          <Button type="submit">Sign in</Button>
        </form>
        <Link href="/login">Owner sign in</Link>
      </Card>
    </main>
  </>;
}
