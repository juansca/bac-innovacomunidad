// First setup: creates the tables and gives admin access to one e-mail.
//   node --env-file=.env.local scripts/osan-admin.mjs persona@ejemplo.org [https://sitio]
// Prints a one-use link to choose the password. Later users are added from the page.
// Run it again for the same e-mail if the only admin loses access.
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import pg from "pg";
import { postgres } from "../supabase/connection.mjs";

const [email, origin = "http://localhost:3000"] = process.argv.slice(2);
if (!email) throw Error("Falta el correo.");
const db = new pg.Client(postgres());
await db.connect();
await db.query(readFileSync(new URL("../supabase/osan.sql", import.meta.url), "utf8"));
const { admin } = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY).auth;
let made = await admin.generateLink({ type: "invite", email });
if (made.error) made = await admin.generateLink({ type: "recovery", email });
if (made.error) throw made.error;
await db.query(
  "INSERT INTO osan_members(user_id, email, role) VALUES ($1, $2, 'admin') ON CONFLICT (user_id) DO UPDATE SET role = 'admin'",
  [made.data.user.id, email],
);
for (const f of (await admin.mfa.listFactors({ userId: made.data.user.id })).data?.factors ?? [])
  await admin.mfa.deleteFactor({ userId: made.data.user.id, id: f.id });
await db.end();
const { verification_type, hashed_token } = made.data.properties;
console.log(`${origin}/observatorio/bases#acceso=${verification_type}.${hashed_token}`);
