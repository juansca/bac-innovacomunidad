import type { Db } from "./bases";
import type { Member } from "./permissions";

// Access log (osan_audit): sign-ins, consultations, uploads, removals and access changes.
// It never holds study values.
export const LOG = "INSERT INTO osan_audit(user_id, email, action, base, detail)";

export async function record(db: Db, who: Member, action: string, detail = "") {
  await db.query(`${LOG} VALUES ($1::uuid, $2::text, $3, NULL, $4)`, [who.id, who.email, action, detail]);
}

// Newest first.
export async function readLog(db: Db) {
  return (await db.query("SELECT at, email, action, base, detail FROM osan_audit ORDER BY id DESC LIMIT 300")).rows;
}
