"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { can, type Action, type Role } from "./permissions";
import s from "./bases.module.css";

// Identity for the whole Observatorio: who is signed in, the steps to sign in, and what
// that person may do. Sections ask `useSession` and never handle passwords or codes.

export async function api(path = "", init?: RequestInit) {
  const response = await fetch("/api/osan" + path, { cache: "no-store", ...init });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Error(data.error ?? "No se pudo completar la operación.");
  return data;
}
export const send = (method: string, body: object): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

// undefined while asking, null without a session. `mfa` is the pending sign-in step.
type Me = { email: string; role: Role; mfa: "ok" | "verify" | "enroll" } | null | undefined;
let me: Me;
const watchers = new Set<() => void>();
function set(next: Me) {
  me = next;
  watchers.forEach((notify) => notify());
}
const watch = (notify: () => void) => {
  watchers.add(notify);
  return () => void watchers.delete(notify);
};
export const refreshSession = () =>
  api("/session")
    .then(set)
    .catch(() => set(null));
export const signOut = () => api("/session", { method: "DELETE" }).finally(() => set(null));

export function useSession() {
  const now = useSyncExternalStore(
    watch,
    () => me,
    () => undefined,
  );
  useEffect(() => {
    if (me === undefined) refreshSession();
  }, []);
  const ready = now?.mfa === "ok";
  // What the pages show. The server checks the same table again on every request.
  return { me: now, ready, may: (action: Action) => ready && can(now.role, action) };
}

// Signs in, or sets the password when the page was opened from an access link.
function Password({ onDone }: { onDone: () => void }) {
  const [link] = useState(() => location.hash.match(/^#acceso=(invite|recovery)\.(\w+)$/));
  const [error, setError] = useState("");
  return (
    <form
      className={s.controls}
      onSubmit={(e) => {
        e.preventDefault();
        const form = Object.fromEntries(new FormData(e.currentTarget));
        api("/session", send("POST", link ? { ...form, type: link[1], token: link[2] } : form))
          .then(() => {
            // Drops the used token from the address.
            if (link) {
              history.replaceState(null, "", "#bases");
              window.dispatchEvent(new HashChangeEvent("hashchange"));
            }
            onDone();
          })
          .catch((x) => setError(x.message));
      }}
    >
      {link && <p className={s.note}>Elegí una contraseña de al menos 10 caracteres para activar tu acceso.</p>}
      <div className={s.row}>
        {!link && <input name="email" type="email" required autoComplete="username" placeholder="Correo" aria-label="Correo" />}
        <input name="password" type="password" required minLength={10} autoComplete={link ? "new-password" : "current-password"} placeholder="Contraseña" aria-label="Contraseña" />
        <button className={s.upload}>{link ? "Guardar contraseña y entrar" : "Ingresar"}</button>
      </div>
      {error && <p className={s.error} role="alert">{error}</p>}
    </form>
  );
}

// Second step of every sign-in. The first time it shows the QR to enrol an authenticator app.
function SecondFactor({ enroll, onDone }: { enroll: boolean; onDone: () => void }) {
  const [setup, setSetup] = useState<{ qr: string; secret: string }>();
  const [error, setError] = useState("");
  useEffect(() => {
    if (enroll)
      api("/session", send("POST", { enroll: true }))
        .then(setSetup)
        .catch((x) => setError(x.message));
  }, [enroll]);
  return (
    <form
      className={s.controls}
      onSubmit={(e) => {
        e.preventDefault();
        api("/session", send("POST", { code: new FormData(e.currentTarget).get("code") }))
          .then(onDone)
          .catch((x) => setError(x.message));
      }}
    >
      <p className={s.note}>
        {enroll
          ? "Para terminar, escaneá el código con una app de autenticación (Google Authenticator, Authy, 1Password u otra) e ingresá los 6 dígitos que muestra. Se piden en cada ingreso."
          : "Ingresá los 6 dígitos de tu app de autenticación."}
      </p>
      {setup && (
        <div className={s.row}>
          {/* eslint-disable-next-line @next/next/no-img-element -- inline QR from the server */}
          <img src={setup.qr} alt="Código QR para la app de autenticación" width={180} height={180} />
          <span className={s.note}>Si no podés escanear, cargá esta clave a mano: <code>{setup.secret}</code></span>
        </div>
      )}
      <div className={s.row}>
        <input name="code" required inputMode="numeric" pattern="[0-9 ]{6,7}" autoComplete="one-time-code" placeholder="Código de 6 dígitos" aria-label="Código de 6 dígitos" />
        <button className={s.upload}>Verificar</button>
      </div>
      {error && <p className={s.error} role="alert">{error}</p>}
    </form>
  );
}

// The whole sign-in: password or access link first, then the second factor.
export function SignIn() {
  const { me } = useSession();
  if (me === undefined) return null;
  if (me === null) return <Password onDone={refreshSession} />;
  return <SecondFactor enroll={me.mfa === "enroll"} onDone={refreshSession} />;
}
