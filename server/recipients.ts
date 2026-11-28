import type { Pool } from "pg";
import { requireOwner } from "./foundation.ts";
import { raw, readOrderContext, uuid, whole } from "./intake-input.ts";
import { ValidationError } from "../src/validation.ts";

type Db = Pick<Pool,"query">;
export const recipientChain = { id: 42220, name: "Celo mainnet" } as const;
export type RecipientRevision = {
  supplier_id: string; revision: number; address: string; chain_id: number; active: boolean;
  control_note: string; recorded_at: Date; recipient_reference: string;
};

function walletAddress(value: string) {
  if (!/^0x[0-9a-fA-F]{40}$/.test(value) || value.length !== 42 || /^0x0{40}$/.test(value)) {
    throw new ValidationError("Wallet address","enter a nonzero 20-byte hexadecimal address");
  }
  return value.toLowerCase();
}

export async function lockRecipient(db: Db, owner: string, supplier: string) {
  const { rows: [row] } = await db.query<{ locked: boolean }>("SELECT sewrelay.lock_recipient($1,$2) AS locked",[owner,supplier]);
  if (!row?.locked) throw new ValidationError("Supplier","recipient unavailable");
}

export async function recipientHistory(db: Db, owner: string, orderId: string) {
  return (await db.query<RecipientRevision>(
    "SELECT r.supplier_id,r.revision,r.address,r.chain_id,r.active,r.control_note,r.recorded_at,s.recipient_reference FROM sewrelay.recipient_revisions r JOIN sewrelay.suppliers s USING(owner_id) WHERE r.owner_id=$1 AND s.id=r.supplier_id AND EXISTS(SELECT FROM sewrelay.quote_revisions q WHERE q.owner_id=r.owner_id AND q.order_id=$2 AND q.supplier_id=r.supplier_id) ORDER BY r.supplier_id,r.revision DESC",
    [owner,orderId],
  )).rows;
}

export async function saveRecipientForSession(pool: Pool, token: unknown, form: FormData) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const owner = await requireOwner(db,token);
    const { orderId, key } = readOrderContext(form);
    const supplier = uuid(form,"Supplier ID");
    const expected = whole(raw(form,"Recipient revision"),"Recipient revision");
    const address = walletAddress(raw(form,"Wallet address"));
    if (address !== walletAddress(raw(form,"Repeat wallet address"))) {
      throw new ValidationError("Wallet address","the two entries do not match");
    }
    if (raw(form,"Chain ID") !== String(recipientChain.id)) throw new ValidationError("Chain","unsupported chain");
    const status = raw(form,"Recipient status");
    if (status !== "active" && status !== "inactive") throw new ValidationError("Recipient status","choose active or inactive");
    const note = raw(form,"Control confirmation").trim();
    if (!note || note.length > 2000 || /\p{C}/u.test(note)) {
      throw new ValidationError("Control confirmation","describe how you confirmed wallet control in plain text");
    }
    const attached = await db.query("SELECT 1 FROM sewrelay.quote_revisions WHERE owner_id=$1 AND order_id=$2 AND supplier_id=$3 LIMIT 1",
      [owner.id,orderId,supplier]);
    if (!attached.rowCount) throw new ValidationError("Supplier","recipient unavailable for this order");
    await lockRecipient(db,owner.id,supplier);
    const active = status === "active";
    const { rows: [prior] } = await db.query<RecipientRevision>("SELECT * FROM sewrelay.recipient_revisions WHERE owner_id=$1 AND request_key=$2",
      [owner.id,key]);
    if (prior) {
      if (prior.supplier_id !== supplier || prior.revision !== expected+1 || prior.address !== address ||
          prior.active !== active || prior.control_note !== note) throw new ValidationError("Recipient","conflicting request replay");
    } else {
      const { rows: [head] } = await db.query<{ revision: number }>(
        "SELECT revision FROM sewrelay.recipient_revisions WHERE owner_id=$1 AND supplier_id=$2 ORDER BY revision DESC LIMIT 1",[owner.id,supplier],
      );
      if ((head?.revision ?? 0) !== expected) throw new ValidationError("Recipient revision","recipient changed. Reload before retrying");
      await db.query("INSERT INTO sewrelay.recipient_revisions(owner_id,supplier_id,revision,request_key,chain_id,address,active,control_note) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",
        [owner.id,supplier,expected+1,key,recipientChain.id,address,active,note]);
    }
    await db.query("COMMIT");
    return orderId;
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }
}
