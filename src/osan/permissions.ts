// Who may do what, in one place. The server enforces it on every request and the pages
// read the same table to decide what to show. No server-only imports here.

export type Role = "admin" | "lector";
// `mfa` is true once the session passed the second factor.
export type Member = { id: string; email: string; role: Role; mfa: boolean };

export const permissions = {
  // See the real study data.
  consultar: ["lector", "admin"],
  // Upload and remove bases.
  cargar: ["admin"],
  // Choose which variables the open view shows.
  publicar: ["admin"],
  // Give and remove access, and read the access log.
  administrar: ["admin"],
} as const satisfies Record<string, readonly Role[]>;
export type Action = keyof typeof permissions;

export const can = (role: Role, action: Action) => (permissions[action] as readonly Role[]).includes(role);

// 401 asks to sign in (or to finish the second factor), 403 says the role is not enough.
// "sesion" is for the sign-in steps themselves, before the second factor.
export const refusal = (who: Member | null, need: Action | "sesion") =>
  !who ? 401 : need === "sesion" ? 0 : !who.mfa ? 401 : can(who.role, need) ? 0 : 403;
