import type { NextRequest } from "next/server";
import { admin, db, guarded } from "@/osan/access";
import { InputError } from "@/osan/commands";

export const runtime = "nodejs";

// Access management only. Every handler needs the "administrar" permission.

// There is no open sign-up. An admin registers the e-mail and hands over a one-use link;
// the person chooses a password with it and enrols a second factor. The same call changes
// the role or renews access: it clears the second factor, for a lost or replaced phone.
export function POST(req: NextRequest) {
  return guarded(
    req,
    "administrar",
    async (who) => {
      const body = await req.json().catch(() => ({}));
      const email = String(body.email ?? "").trim().toLowerCase();
      const role = body.role === "admin" ? "admin" : "lector";
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 200) throw new InputError("Correo inválido.");
      let made = await admin().generateLink({ type: "invite", email });
      if (made.error) made = await admin().generateLink({ type: "recovery", email });
      if (made.error || !made.data.user) throw new InputError("No se pudo generar el enlace de acceso.");
      const { hashed_token, verification_type } = made.data.properties;
      const factors = await admin().mfa.listFactors({ userId: made.data.user.id });
      for (const f of factors.data?.factors ?? []) await admin().mfa.deleteFactor({ userId: made.data.user.id, id: f.id });
      await db().query(
        `WITH m AS (
           INSERT INTO osan_members(user_id, email, role) VALUES ($1::uuid, $2::text, $3::text)
           ON CONFLICT (user_id) DO UPDATE SET role = excluded.role
         )
         INSERT INTO osan_audit(user_id, email, action, detail) VALUES ($4::uuid, $5::text, 'alta', $3::text || ' ' || $2::text)`,
        [made.data.user.id, email, role, who.id, who.email],
      );
      // In the fragment, so the token stays out of server logs.
      return { email, role, link: `${req.nextUrl.origin}/observatorio#acceso=${verification_type}.${hashed_token}` };
    },
    201,
  );
}

export function GET(req: NextRequest) {
  return guarded(req, "administrar", async () => (await db().query("SELECT user_id AS id, email, role FROM osan_members ORDER BY email")).rows);
}

// Ends the access at once: the role goes first, then the account and its sessions.
export function DELETE(req: NextRequest) {
  return guarded(req, "administrar", async (who) => {
    const id = req.nextUrl.searchParams.get("user") ?? "";
    if (!/^[0-9a-f-]{36}$/.test(id) || id === who.id) throw new InputError("No podés quitar tu propio acceso.");
    await db().query(
      `WITH d AS (DELETE FROM osan_members WHERE user_id = $1::uuid RETURNING email)
       INSERT INTO osan_audit(user_id, email, action, detail) SELECT $2::uuid, $3::text, 'baja', email FROM d`,
      [id, who.id, who.email],
    );
    const { error } = await admin().deleteUser(id);
    if (error && error.status !== 404) throw error;
  });
}
