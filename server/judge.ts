import type { Pool } from "pg";
import { createSessionToken, sessionHash, validPasswordInput, verifyPassword } from "./credentials.ts";

type Database = Pick<Pool,"query">;
const dummySalt = Buffer.alloc(16);
const dummyHash = Buffer.alloc(64);
export const judgeCookie = "sewrelay_judge_session";
export const judgeSessionSeconds = 3600;

async function takeSlot(db:Database,bucket:"login"|"access") {
  const {rows:[row]} = await db.query<{allowed:boolean}>("SELECT sewrelay.take_judge_slot($1) AS allowed",[bucket]);
  return row?.allowed===true;
}

export async function authenticateJudge(db:Database,email:unknown,password:unknown) {
  if (!await takeSlot(db,"login")) return {status:"limited"} as const;
  if (typeof email!=="string" || email.length>254 || !validPasswordInput(password)) return {status:"invalid"} as const;
  const normalized = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+$/.test(normalized)) return {status:"invalid"} as const;
  const {rows:[account]} = await db.query<{password_salt:Buffer;password_hash:Buffer}>(
    "SELECT password_salt,password_hash FROM sewrelay.judge_account WHERE email=$1",[normalized]);
  if (!await verifyPassword(password,account?.password_salt ?? dummySalt,account?.password_hash ?? dummyHash) || !account) {
    return {status:"invalid"} as const;
  }
  const token = createSessionToken();
  await db.query("DELETE FROM sewrelay.judge_sessions WHERE expires_at<=now()");
  await db.query(
    "INSERT INTO sewrelay.judge_sessions(token_hash,expires_at) VALUES($1,now()+$2*interval '1 second')",
    [sessionHash(token),judgeSessionSeconds],
  );
  return {status:"authenticated",token} as const;
}

export async function logoutJudge(db:Database,token:unknown) {
  const hash = sessionHash(token);
  if (hash) await db.query("DELETE FROM sewrelay.judge_sessions WHERE token_hash=$1",[hash]);
}

type Example = {slug:string;title:string;request:string;budget:string;decision:string;
  quotes:{supplier:string;price:string;delivery:string;note:string}[]};

export async function readJudgeWorkspace(db:Database,token:unknown) {
  const hash = sessionHash(token);
  if (!hash) return {status:"unauthorized"} as const;
  const {rows:[session]} = await db.query(
    "SELECT 1 FROM sewrelay.judge_sessions WHERE token_hash=$1 AND expires_at>now()",[hash]);
  if (!session) return {status:"unauthorized"} as const;
  if (!await takeSlot(db,"access")) return {status:"limited"} as const;
  const {rows:examples} = await db.query<Example>(
    "SELECT slug,title,request,budget,quotes,decision FROM sewrelay.judge_examples ORDER BY slug");
  return {status:"ready",examples} as const;
}
