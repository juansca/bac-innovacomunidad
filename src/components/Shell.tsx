"use client";
// App shell: top bar with role selector and reset, side navigation (desktop) and bottom navigation (phone).
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useAppState } from "@/state/provider";
import { ROLE_NAME, ROLES, canView, type Section } from "@/domain/permissions";
import { formatLongDate } from "@/domain/labels";
import type { Role } from "@/domain/types";
import { Button, cx } from "./ui";
import Image from "next/image";
import { Partners } from "@/osan/AtlasAudience";

const SECTIONS: { href: string; text: string; short?: string; section?: Section }[] = [
  { href: "/", text: "Inicio", short: "Inicio" },
  { href: "/organizaciones", text: "Organizaciones", short: "Organiz." },
  { href: "/ofertas", text: "Ofertas y oferentes", short: "Ofertas" },
  { href: "/deposito", text: "Depósito", short: "Depósito" },
  { href: "/pedidos", text: "Pedidos y entregas", short: "Pedidos" },
  { href: "/agenda", text: "Agenda logística" },
  { href: "/mapa", text: "Mapa" },
  { href: "/tablero", text: "Tablero de gestión" },
  { href: "/historial", text: "Historial de cambios", section: "history" },
  { href: "/importacion", text: "Importación de planillas", section: "import" },
];

const EXTRA = [
  { href: "/observatorio", text: "Observatorio · demo local" },
  { href: "/casos", text: "Catálogo de casos de uso" },
  { href: "/proximas-etapas", text: "Próximas etapas" },
];

export function Shell({ children }: { children: ReactNode }) {
  const { state, dispatch, reset } = useAppState();
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  if (pathname.startsWith("/observatorio") || pathname === "/demo-vista-publica") return children;

  const visible = SECTIONS.filter((s) => !s.section || canView(state.role, s.section));
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href) || (href === "/ofertas" && pathname.startsWith("/oferentes")));

  const switchRole = (role: Role) => {
    dispatch({ type: "switchRole", role });
    setMenuOpen(false);
    // If the current section is no longer visible for the new role, go home.
    const section = SECTIONS.find((s) => s.href !== "/" && pathname.startsWith(s.href));
    if (section?.section && !canView(role, section.section)) router.push("/");
  };

  const standalonePage = pathname.startsWith("/casos") || pathname.startsWith("/proximas-etapas") || pathname.startsWith("/demo");

  const roleSelect = (className: string) => (
    <select value={state.role} onChange={(ev) => switchRole(ev.target.value as Role)} className={className} aria-label="Rol de la demo">
      {ROLES.map((r) => (
        <option key={r} value={r}>
          {ROLE_NAME[r]} · {state.users[r]}
        </option>
      ))}
    </select>
  );

  return (
    <div className="crm flex min-h-screen flex-col">
      <a href="#contenido" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2">
        Saltar al contenido
      </a>
      <header className="sticky top-0 z-40 border-b border-verde-800 bg-verde-900 text-white">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-2">
          <Link href="/" className="flex min-w-0 items-center gap-2 font-bold leading-tight">
            <Image unoptimized src="/banco.png" width={100} height={28} alt="" className="h-9 w-24 shrink-0 rounded-md bg-white p-1 object-contain xl:hidden" />
            <span className="min-w-0">
              <span className="block truncate text-[15px]">Banco de Alimentos Córdoba</span>
              <span className="block truncate text-xs font-normal text-verde-200">
                <span className="hidden sm:inline">Plataforma de gestión · </span>Prototipo con datos simulados
              </span>
            </span>
          </Link>
          <div className="hidden xl:block"><Partners /></div>
          <div className="ml-auto hidden items-center gap-3 md:flex">
            <span className="text-sm text-verde-200">Hoy en la demo: {formatLongDate(state.today)}</span>
            <label className="flex items-center gap-2 text-sm">
              <span className="text-verde-200">Rol</span>
              {roleSelect("min-h-10 rounded-md border border-verde-700 bg-verde-800 px-2 text-white")}
            </label>
            <Button small variant="ghost" onClick={() => setConfirmReset(true)}>
              Restaurar demo
            </Button>
          </div>
          <button type="button" className="ml-auto grid h-11 w-11 place-items-center rounded-md border border-verde-700 md:hidden" aria-expanded={menuOpen} aria-controls="menu-movil" onClick={() => setMenuOpen((v) => !v)}>
            <span className="sr-only">Menú</span>
            <span aria-hidden="true" className="text-xl">
              ☰
            </span>
          </button>
        </div>
        {menuOpen && (
          <div id="menu-movil" className="border-t border-verde-800 bg-verde-900 px-4 py-3 md:hidden">
            <div className="mb-3"><Partners /></div>
            <p className="mb-2 text-sm text-verde-200">Hoy en la demo: {formatLongDate(state.today)}</p>
            <label className="mb-3 block text-sm">
              <span className="text-verde-200">Rol de la demo</span>
              {roleSelect("mt-1 min-h-11 w-full rounded-md border border-verde-700 bg-verde-800 px-2 text-white")}
            </label>
            <nav aria-label="Secciones" className="grid grid-cols-2 gap-1">
              {[...visible, ...EXTRA].map((s) => (
                <Link key={s.href} href={s.href} onClick={() => setMenuOpen(false)} className={cx("rounded-md px-3 py-2 text-[15px]", isActive(s.href) ? "bg-verde-800 font-semibold" : "hover:bg-verde-800")}>
                  {s.text}
                </Link>
              ))}
            </nav>
            <Button small variant="ghost" className="mt-3 w-full" onClick={() => setConfirmReset(true)}>
              Restaurar demo
            </Button>
          </div>
        )}
      </header>

      <div className="mx-auto flex w-full max-w-7xl flex-1 gap-6 px-4 py-4 sm:py-6">
        {!standalonePage && (
          <nav aria-label="Secciones" className="hidden w-56 shrink-0 md:block">
            <ul className="sticky top-20 flex flex-col gap-1">
              {visible.map((s) => (
                <li key={s.href}>
                  <Link href={s.href} aria-current={isActive(s.href) ? "page" : undefined} className={cx("block rounded-md px-3 py-2 font-semibold", isActive(s.href) ? "bg-verde-900 text-white" : "text-tinta-700 hover:bg-verde-100")}>
                    {s.text}
                  </Link>
                </li>
              ))}
              <li className="mt-4 border-t border-crema-200 pt-3">
                {EXTRA.map((s) => (
                  <Link key={s.href} href={s.href} className="block rounded-md px-3 py-2 text-sm text-tinta-500 hover:bg-crema-100">
                    {s.text}
                  </Link>
                ))}
              </li>
            </ul>
          </nav>
        )}
        <main id="contenido" className="min-w-0 flex-1 pb-20 md:pb-0">
          {children}
        </main>
      </div>

      {!standalonePage && (
        <nav aria-label="Secciones principales" className="fixed inset-x-0 bottom-0 z-30 border-t border-crema-200 bg-white md:hidden">
          <ul className="grid grid-cols-5">
            {SECTIONS.slice(0, 5).map((s) => (
              <li key={s.href}>
                <Link
                  href={s.href}
                  aria-current={isActive(s.href) ? "page" : undefined}
                  className={cx("flex min-h-14 flex-col items-center justify-center border-t-4 px-1 text-xs font-semibold", isActive(s.href) ? "border-tierra-500 text-verde-900" : "border-transparent text-tinta-500")}
                >
                  {s.short}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}

      {confirmReset && (
        <div role="dialog" aria-modal="true" aria-labelledby="titulo-restaurar" className="fixed inset-0 z-50 grid place-items-center bg-verde-950/50 p-4">
          <div className="w-full max-w-md rounded-lg bg-white p-5 shadow-xl">
            <h2 id="titulo-restaurar" className="text-xl font-bold text-verde-900">
              Restaurar la demo
            </h2>
            <p className="mt-2 text-tinta-700">Se borran los cambios que hiciste en este navegador y la demo vuelve a su estado inicial, con la fecha de hoy.</p>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <Button variant="text" onClick={() => setConfirmReset(false)}>
                Cancelar
              </Button>
              <Button
                onClick={() => {
                  reset();
                  setConfirmReset(false);
                  setMenuOpen(false);
                  router.push("/");
                }}
              >
                Restaurar
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
