import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { Pool } from "pg";
import { postgres } from "../../supabase/connection.mjs";
import type { Db } from "./bases";
import { InputError } from "./commands";
import { refusal, type Action, type Member, type Role } from "./permissions";

// Identity and the second factor come from Supabase Auth, the role from osan_members.
// All are checked here, on the server, for every request. The browser never talks to Supabase.

// A session ends this long after signing in, whatever its activity.
export const SESSION_HOURS = 8;

const url = () => process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const publicKey = () => process.env.SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

let pool: Pool | undefined;
export const db = (): Db => (pool ??= new Pool({ ...postgres(), max: 3 }));

export async function auth() {
  const jar = await cookies();
  return createServerClient(url(), publicKey(), {
    cookieOptions: {
      name: "osan-sesion",
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/api/osan",
    },
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (all) => all.forEach(({ name, value, options }) => jar.set(name, value, options)),
    },
  }).auth;
}

export const admin = () =>
  createClient(url(), process.env.SUPABASE_SERVICE_ROLE_KEY ?? "", {
    auth: { persistSession: false, autoRefreshToken: false },
  }).auth.admin;

export async function member(): Promise<Member | null> {
  const session = await auth();
  // Asks Supabase, so a deleted or banned user stops at once.
  const { data } = await session.getUser();
  if (!data.user) return null;
  // The token Supabase just accepted says when and how the person signed in.
  const token = (await session.getSession()).data.session?.access_token ?? "";
  const claims = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString() || "{}");
  const age = Date.now() / 1000 - Math.min(...((claims.amr ?? []) as { timestamp: number }[]).map((m) => m.timestamp));
  if (!(age > -60 && age < SESSION_HOURS * 3600)) {
    await session.signOut({ scope: "local" });
    return null;
  }
  const { rows } = await db().query("SELECT role FROM osan_members WHERE user_id = $1", [data.user.id]);
  if (!rows[0]) return null;
  return { id: data.user.id, email: data.user.email ?? "", role: rows[0].role as Role, mfa: claims.aal === "aal2" };
}

export const reply = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });

// Cookies travel on their own, so a change must come from this site's own pages.
function foreign(req: NextRequest) {
  if (req.method === "GET") return false;
  const origin = req.headers.get("origin");
  return !origin || new URL(origin).host !== req.headers.get("host");
}

// `need` null is for signing in and out. "sesion" accepts a session without second factor.
export async function guarded(req: NextRequest, need: Action | "sesion" | null, work: (who: Member) => unknown, status = 200) {
  if (!process.env.POSTGRES_URL || !url() || !process.env.OSAN_DATA_KEY) return reply({ error: "El acceso a las bases no está configurado." }, 503);
  if (foreign(req)) return reply({ error: "Origen no permitido." }, 403);
  try {
    const who = need && (await member());
    const refused = need ? refusal(who, need) : 0;
    if (refused === 401) return reply({ error: "Iniciá sesión para continuar." }, 401);
    if (refused) return reply({ error: "Tu usuario no tiene permiso para esto." }, 403);
    return reply((await work(who as Member)) ?? {}, status);
  } catch (error) {
    if (error instanceof InputError) return reply({ error: error.message }, 400);
    console.error(error);
    return reply({ error: "No se pudo acceder a las bases." }, 500);
  }
}
