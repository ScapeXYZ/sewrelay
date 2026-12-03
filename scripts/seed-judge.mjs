import { Pool } from "pg";
import { hashPassword } from "../server/credentials.ts";

const connection = process.env.SEWRELAY_SEED_DATABASE_URL;
const email = process.env.SEWRELAY_JUDGE_EMAIL?.trim().toLowerCase();
const password = process.env.SEWRELAY_JUDGE_PASSWORD;
if (!connection || !email || email.length>254 || !/^[^\s@]+@[^\s@]+$/.test(email) || !password) {
  throw new Error("Configure the database-owner connection and dedicated judge login privately.");
}
const examples = [
  {slug:"01-school-uniforms",title:"School uniforms for a new term",
    request:"A school office needs 60 navy uniforms delivered before the term starts. The prices below cover all 60 uniforms.",
    budget:"NGN 360,000 total",
    quotes:[
      {supplier:"Practice Tailoring A",price:"NGN 330,000",delivery:"6 days",note:"Includes fittings and delivery."},
      {supplier:"Practice Tailoring B",price:"NGN 312,000",delivery:"12 days",note:"Delivery falls after the first school day."},
    ],decision:"The simulated buyer shortlisted A. It fits the budget and meets the school deadline."},
  {slug:"02-market-aprons",title:"Aprons for a weekend food market",
    request:"A food-stall group needs 24 washable aprons ready by Friday. The prices below cover the full batch.",
    budget:"NGN 120,000 total",
    quotes:[
      {supplier:"Practice Textiles A",price:"NGN 108,000",delivery:"3 days",note:"Cotton fabric and local pickup."},
      {supplier:"Practice Textiles B",price:"NGN 132,000",delivery:"2 days",note:"Includes logo embroidery the buyer did not request."},
    ],decision:"The simulated buyer shortlisted A. Both can meet the deadline, but only A fits the budget."},
  {slug:"03-hotel-linen",title:"Replacement towels for a small hotel",
    request:"A hotel needs 40 white bath towels within one week and wants to check thickness before choosing.",
    budget:"NGN 240,000 total",
    quotes:[
      {supplier:"Practice Linen A",price:"NGN 216,000",delivery:"5 days",note:"Offers a sample and includes delivery."},
      {supplier:"Practice Linen B",price:"NGN 208,000",delivery:"7 days",note:"Minimum order is 60 towels at this rate, so the actual order would cost NGN 312,000."},
    ],decision:"The simulated buyer requested a sample from A. No order was placed."},
];

const {salt,hash}=await hashPassword(password);
const pool=new Pool({connectionString:connection});
const db=await pool.connect();
try {
  await db.query("BEGIN");
  const existing=await db.query("SELECT 1 FROM sewrelay.owners WHERE email=$1",[email]);
  if (existing.rowCount) throw new Error("Use an email distinct from every owner account.");
  await db.query(`INSERT INTO sewrelay.judge_account(singleton,email,password_salt,password_hash) VALUES(true,$1,$2,$3)
    ON CONFLICT(singleton) DO UPDATE SET email=excluded.email,password_salt=excluded.password_salt,password_hash=excluded.password_hash`,
    [email,salt,hash]);
  await db.query("DELETE FROM sewrelay.judge_sessions");
  for (const {slug,title,request,budget,quotes,decision} of examples) {
    await db.query(`INSERT INTO sewrelay.judge_examples(slug,title,request,budget,quotes,decision) VALUES($1,$2,$3,$4,$5,$6)
      ON CONFLICT(slug) DO UPDATE SET title=excluded.title,request=excluded.request,budget=excluded.budget,
        quotes=excluded.quotes,decision=excluded.decision`,[slug,title,request,budget,JSON.stringify(quotes),decision]);
  }
  await db.query("COMMIT");
  console.log("Dedicated judge account and three synthetic examples provisioned.");
} catch {
  await db.query("ROLLBACK");
  console.error("Judge seed failed. Verify migration 021, the database-owner role, and a distinct judge email.");
  process.exitCode=1;
} finally {
  db.release();
  await pool.end();
}
