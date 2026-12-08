import type { NextRequest } from "next/server";
import { auth, db, guarded } from "@/osan/access";
import { record } from "@/osan/audit";
import { InputError } from "@/osan/commands";

export const runtime = "nodejs";

// Identity only: who is signed in and the steps to sign in and out.

// `mfa` tells the page which step is next: enrol the second factor, enter its code, or none.
export function GET(req: NextRequest) {
  return guarded(req, "sesion", async ({ email, role, mfa }) => {
    if (mfa) return { email, role, mfa: "ok" };
    const factors = await (await auth()).mfa.listFactors();
    return { email, role, mfa: factors.data?.totp.length ? "verify" : "enroll" };
  });
}

// Steps of signing in. Without a code: e-mail and password, or an access link and a new
// password. Then, already with a session: enrol an authenticator app, or enter its code.
export async function POST(req: NextRequest) {
  const { email, password, token, type, enroll, code } = await req.json().catch(() => ({}));
  if (enroll)
    return guarded(req, "sesion", async () => {
      const { mfa } = await auth();
      // Only one pending enrolment at a time.
      for (const f of (await mfa.listFactors()).data?.all ?? []) if (f.status === "unverified") await mfa.unenroll({ factorId: f.id });
      const made = await mfa.enroll({ factorType: "totp", issuer: "OSAN Bases" });
      if (made.error) throw new InputError("No se pudo iniciar el segundo factor.");
      return { qr: made.data.totp.qr_code, secret: made.data.totp.secret };
    });
  if (code !== undefined)
    return guarded(req, "sesion", async (who) => {
      const { mfa } = await auth();
      const all = (await mfa.listFactors()).data?.all ?? [];
      const factor = all.find((f) => f.status === "verified") ?? all[0];
      const checked = factor && (await mfa.challengeAndVerify({ factorId: factor.id, code: String(code).replace(/\s/g, "") }));
      if (!checked || checked.error) throw new InputError("Código incorrecto o vencido.");
      await record(db(), who, "ingreso");
    });
  return guarded(req, null, async () => {
    if (typeof password !== "string" || password.length < 10 || password.length > 200)
      throw new InputError("La contraseña debe tener al menos 10 caracteres.");
    const session = await auth();
    if (typeof token === "string") {
      const opened = await session.verifyOtp({ token_hash: token, type: type === "recovery" ? "recovery" : "invite" });
      if (opened.error) throw new InputError("El enlace de acceso venció o ya fue usado. Pedí uno nuevo.");
      const saved = await session.updateUser({ password });
      if (saved.error) throw new InputError("No se pudo guardar la contraseña. Probá con otra.");
    } else {
      const { error } = await session.signInWithPassword({ email: String(email ?? ""), password });
      if (error) throw new InputError("Correo o contraseña incorrectos.");
    }
  });
}

export function DELETE(req: NextRequest) {
  return guarded(req, null, async () => void (await (await auth()).signOut({ scope: "local" })));
}
