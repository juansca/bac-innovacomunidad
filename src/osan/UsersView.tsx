"use client";

import { useCallback, useEffect, useState } from "react";
import { api, send, useSession } from "./session";
import a from "./atlas.module.css";
import s from "./bases.module.css";

// Access management: who can enter, with which role, and the access log. Shown and
// served only with the "administrar" permission.

type Entry = { at: string; email: string; action: string; base: number | null; detail: string };

function AccessLog() {
  const [log, setLog] = useState<Entry[]>();
  return (
    <details className={s.controls} onToggle={(e) => e.currentTarget.open && api("/log").then(setLog).catch(() => setLog([]))}>
      <summary>Registro de accesos</summary>
      <ul className={s.note}>
        {log?.map((l, i) => (
          <li key={i}>
            {new Date(l.at).toLocaleString("es-AR")} · {l.email} · {l.action}
            {l.base === null ? "" : ` · base ${l.base}`} {l.detail}
          </li>
        ))}
      </ul>
    </details>
  );
}

function Invite({ me }: { me: string }) {
  const [made, setMade] = useState<{ email: string; link: string }>();
  const [error, setError] = useState("");
  const [users, setUsers] = useState<{ id: string; email: string; role: string }[]>([]);
  const list = useCallback(
    () =>
      api("/users")
        .then(setUsers)
        .catch((x) => setError(x.message)),
    [],
  );
  useEffect(() => {
    list();
  }, [list]);
  return (
    <form
      className={s.controls}
      onSubmit={(e) => {
        e.preventDefault();
        setError("");
        api("/users", send("POST", Object.fromEntries(new FormData(e.currentTarget))))
          .then(setMade)
          .then(list)
          .catch((x) => setError(x.message));
      }}
    >
      <div className={s.row}>
        <strong>Dar acceso</strong>
        <input name="email" type="email" required placeholder="Correo de la persona" aria-label="Correo de la persona" />
        <select name="role" aria-label="Rol">
          <option value="lector">Lector: solo consulta</option>
          <option value="admin">Admin: sube, quita y da acceso</option>
        </select>
        <button className={s.chip}>Generar enlace</button>
      </div>
      {made && (
        <div className={s.row}>
          <input readOnly aria-label={"Enlace de acceso para " + made.email} value={made.link} onFocus={(e) => e.target.select()} style={{ flex: "1 1 320px" }} />
          <span className={s.note}>Enviá este enlace a {made.email} por un canal privado. Sirve una sola vez y vence pronto. Si la persona ya tenía acceso, deberá elegir contraseña y enrolar de nuevo su segundo factor.</span>
        </div>
      )}
      {error && <p className={s.error} role="alert">{error}</p>}
      <ul className={s.note}>
        {users.map((u) => (
          <li key={u.id} className={s.row}>
            {u.email} · {u.role}
            {u.email !== me && (
              <button
                type="button"
                className={s.chip}
                onClick={() =>
                  confirm(`¿Quitar el acceso de ${u.email}? Se borra su cuenta.`) &&
                  api("/users?user=" + u.id, { method: "DELETE" })
                    .then(list)
                    .catch((x) => setError(x.message))
                }
              >
                Quitar acceso
              </button>
            )}
          </li>
        ))}
      </ul>
    </form>
  );
}

export function Users() {
  const { me, may } = useSession();
  return (
    <>
      <header className={a.tools}>
        <div>
          <div className={a.location}>Observatorio · administración</div>
          <h1>Usuarios y permisos</h1>
        </div>
      </header>
      <section className={a.panel + " " + s.body} aria-label="Usuarios y permisos">
        {may("administrar") ? (
          <>
            <p className={s.note}>
              Lector: consulta las bases del estudio. Admin: además carga y quita bases, y gestiona accesos. Todo
              ingreso pide contraseña y segundo factor.
            </p>
            <Invite me={me!.email} />
            <AccessLog />
          </>
        ) : (
          <p className={s.note}>
            {me === undefined ? "Comprobando la sesión…" : "Esta página es para quienes administran los accesos."}
          </p>
        )}
      </section>
    </>
  );
}
