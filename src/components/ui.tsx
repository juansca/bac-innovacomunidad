"use client";
// Shared UI components. Sober, accessible and phone-friendly. All visible text is Spanish.
import Link from "next/link";
import { useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import type { Tone } from "@/domain/labels";

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

type Variant = "primary" | "secondary" | "danger" | "text" | "ghost";

const BUTTON_STYLE: Record<Variant, string> = {
  primary: "bg-verde-900 text-white hover:bg-verde-800 disabled:bg-tinta-300",
  secondary: "border border-verde-900 text-verde-900 bg-white hover:bg-verde-50 disabled:border-tinta-300 disabled:text-tinta-300",
  danger: "border border-rojo-700 text-rojo-700 bg-white hover:bg-rojo-100 disabled:border-tinta-300 disabled:text-tinta-300",
  text: "text-verde-900 hover:bg-verde-50 underline-offset-4 hover:underline disabled:text-tinta-300",
  // On the dark header.
  ghost: "border border-crema-200 text-white bg-transparent hover:bg-verde-800",
};

const BUTTON_BASE = "inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 py-2 text-base font-semibold leading-tight transition-colors disabled:cursor-not-allowed";

export function Button({ variant = "primary", small, className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; small?: boolean }) {
  return <button type="button" {...props} className={cx(BUTTON_BASE, BUTTON_STYLE[variant], small && "min-h-9 px-3 py-1 text-sm", className)} />;
}

export function LinkButton({ href, variant = "secondary", small, className, children }: { href: string; variant?: Variant; small?: boolean; className?: string; children: ReactNode }) {
  return (
    <Link href={href} className={cx(BUTTON_BASE, BUTTON_STYLE[variant], small && "min-h-9 px-3 py-1 text-sm", className)}>
      {children}
    </Link>
  );
}

const TONE_STYLE: Record<Tone, string> = {
  neutral: "bg-crema-200 text-tinta-700",
  progress: "bg-azul-100 text-azul-700",
  ok: "bg-verde-100 text-verde-900",
  warning: "bg-ambar-100 text-ambar-700",
  error: "bg-rojo-100 text-rojo-700",
};

export function Tag({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cx("inline-flex items-center rounded px-2 py-0.5 text-sm font-semibold whitespace-nowrap", TONE_STYLE[tone], className)}>{children}</span>;
}

export function Card({ title, actions, children, className, id }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={cx("rounded-lg border border-crema-200 bg-white p-4 shadow-sm sm:p-5", className)} aria-label={typeof title === "string" ? title : undefined}>
      {(title || actions) && (
        <header className="mb-3 flex flex-wrap items-start justify-between gap-2">
          {title && <h2 className="text-lg font-bold text-verde-900">{title}</h2>}
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function PageHeader({ title, subtitle, actions, back, tag }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; back?: { href: string; text: string }; tag?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {back && (
          <Link href={back.href} className="mb-1 inline-block text-sm font-semibold text-verde-700 hover:underline">
            ← {back.text}
          </Link>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold leading-tight text-verde-950 sm:text-3xl">{title}</h1>
          {tag}
        </div>
        {subtitle && <p className="mt-1 text-tinta-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Field({ label, hint, error, children, required }: { label: string; hint?: string; error?: string; children: (id: string) => ReactNode; required?: boolean }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-semibold text-tinta-700">
        {label}
        {required && (
          <span aria-hidden="true" className="text-tierra-500">
            {" "}
            *
          </span>
        )}
      </label>
      {hint && <p className="text-sm text-tinta-500">{hint}</p>}
      {children(id)}
      {error && (
        <p className="text-sm font-semibold text-rojo-700" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

const INPUT_STYLE = "min-h-11 w-full rounded-md border border-tinta-300 bg-white px-3 py-2 text-base text-tinta-900 placeholder:text-tinta-300 focus:border-verde-700";

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx(INPUT_STYLE, props.className)} />;
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={cx(INPUT_STYLE, props.className)} />;
}

export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={3} {...props} className={cx(INPUT_STYLE, "min-h-20", props.className)} />;
}

export function Notice({ tone = "neutral", children, title }: { tone?: Tone; children: ReactNode; title?: string }) {
  const border: Record<Tone, string> = { neutral: "border-tinta-300", progress: "border-azul-700", ok: "border-verde-700", warning: "border-ambar-700", error: "border-rojo-700" };
  return (
    <div role={tone === "error" ? "alert" : "note"} className={cx("rounded-md border-l-4 px-4 py-3 text-tinta-700", border[tone], TONE_STYLE[tone].split(" ")[0])}>
      {title && <p className="font-bold">{title}</p>}
      <div className="text-[15px] leading-snug">{children}</div>
    </div>
  );
}

export function SummaryList({ items, columns = 1 }: { items: { term: string; value: ReactNode }[]; columns?: 1 | 2 | 3 }) {
  return (
    <dl className={cx("grid gap-x-6 gap-y-3", columns === 2 && "sm:grid-cols-2", columns === 3 && "sm:grid-cols-3")}>
      {items.map((it) => (
        <div key={it.term} className="border-b border-crema-200 pb-2 last:border-0">
          <dt className="text-sm text-tinta-500">{it.term}</dt>
          <dd className="font-semibold text-tinta-900">{it.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export interface Column<T> {
  key: string;
  title: string;
  render: (row: T) => ReactNode;
  numeric?: boolean;
  /** Used as the card title on phones instead of a labelled row. */
  isTitle?: boolean;
}

/** Table on desktop; stacked cards on phones. */
export function Table<T>({ columns, rows, rowKey, empty = "No hay registros", highlight }: { columns: Column<T>[]; rows: T[]; rowKey: (row: T) => string; empty?: string; highlight?: (row: T) => boolean }) {
  if (rows.length === 0) return <p className="rounded-md bg-crema-100 px-4 py-6 text-center text-tinta-500">{empty}</p>;
  const titleColumn = columns.find((c) => c.isTitle);
  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-[15px]">
          <thead>
            <tr className="border-b-2 border-verde-200 text-left text-sm text-tinta-500">
              {columns.map((c) => (
                <th key={c.key} scope="col" className={cx("px-2 py-2 font-semibold", c.numeric && "text-right")}>
                  {c.title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={rowKey(row)} className={cx("border-b border-crema-200 align-top", highlight?.(row) && "bg-ambar-100/50")}>
                {columns.map((c) => (
                  <td key={c.key} className={cx("px-2 py-2", c.numeric && "text-right tabular-nums")}>
                    {c.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="flex flex-col gap-3 md:hidden">
        {rows.map((row) => (
          <li key={rowKey(row)} className={cx("rounded-md border border-crema-200 bg-white p-3", highlight?.(row) && "bg-ambar-100/50")}>
            {titleColumn && <div className="mb-2 font-semibold">{titleColumn.render(row)}</div>}
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[15px]">
              {columns
                .filter((c) => !c.isTitle)
                .map((c) => (
                  <div key={c.key} className="contents">
                    <dt className="text-sm text-tinta-500">{c.title}</dt>
                    <dd className={cx(c.numeric && "tabular-nums")}>{c.render(row)}</dd>
                  </div>
                ))}
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
}

export function Tabs({ tabs, active, onChange }: { tabs: { id: string; title: string; count?: number }[]; active: string; onChange: (id: string) => void }) {
  return (
    <div
      role="tablist"
      aria-label="Secciones"
      className="relative -mx-4 mb-4 flex gap-1 overflow-x-auto border-b border-crema-200 px-4 pr-10 sm:mx-0 sm:px-0 sm:pr-0 after:pointer-events-none after:sticky after:right-0 after:-ml-8 after:w-8 after:shrink-0 after:bg-gradient-to-l after:from-crema-50 after:content-[''] sm:after:hidden"
    >
      {tabs.map((t) => {
        const isActive = t.id === active;
        return (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={isActive}
            tabIndex={isActive ? 0 : -1}
            data-tab={t.id}
            onClick={() => onChange(t.id)}
            onKeyDown={(ev) => {
              const i = tabs.findIndex((x) => x.id === active);
              const next = ev.key === "ArrowRight" ? tabs[(i + 1) % tabs.length] : ev.key === "ArrowLeft" ? tabs[(i - 1 + tabs.length) % tabs.length] : null;
              if (!next) return;
              ev.preventDefault();
              onChange(next.id);
              ev.currentTarget.parentElement?.querySelector<HTMLElement>(`[data-tab="${next.id}"]`)?.focus();
            }}
            className={cx("min-h-11 whitespace-nowrap border-b-4 px-3 py-2 font-semibold", isActive ? "border-tierra-500 text-verde-950" : "border-transparent text-tinta-500 hover:text-verde-900")}
          >
            {t.title}
            {t.count !== undefined && (
              <>
                {" "}
                <span className="rounded-full bg-crema-200 px-2 text-sm text-tinta-700">{t.count}</span>
              </>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function Modal({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(ev) => {
        if (ev.target === ref.current) onClose();
      }}
      className="m-auto w-[min(100vw-2rem,40rem)] rounded-lg border border-crema-200 bg-white p-0 text-tinta-900 shadow-xl backdrop:bg-verde-950/50"
    >
      <div className="p-5">
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 className="text-xl font-bold text-verde-900">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="min-h-11 min-w-11 rounded-md text-2xl leading-none text-tinta-500 hover:bg-crema-100">
            ×
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function Stat({ title, value, detail, tone, href }: { title: string; value: ReactNode; detail?: string; tone?: Tone; href?: string }) {
  const content = (
    <>
      <p className="text-sm font-semibold text-tinta-500">{title}</p>
      <p className={cx("mt-1 font-bold tabular-nums", typeof value === "string" && value.length > 10 ? "text-xl leading-snug" : "text-3xl", tone === "warning" ? "text-ambar-700" : tone === "error" ? "text-rojo-700" : "text-verde-950")}>{value}</p>
      {detail && <p className="mt-1 text-sm text-tinta-500">{detail}</p>}
    </>
  );
  const style = "block rounded-lg border border-crema-200 bg-white p-4 shadow-sm";
  return href ? (
    <Link href={href} className={cx(style, "hover:border-verde-500")}>
      {content}
    </Link>
  ) : (
    <div className={style}>{content}</div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-md bg-crema-100 px-4 py-6 text-center text-tinta-500">{children}</p>;
}

/** Reminder that a person at the Bank makes the decision. */
export function DecisionNote({ children }: { children?: ReactNode }) {
  return (
    <p className="rounded-md border border-dashed border-verde-500 bg-verde-50 px-3 py-2 text-sm text-verde-900">
      <strong>El sistema sugiere; la decisión la toma el Banco.</strong> {children}
    </p>
  );
}

export function downloadCSV(fileName: string, headers: string[], rows: (string | number | undefined | null)[][]) {
  const escape = (v: string | number | undefined | null) => {
    const str = v === undefined || v === null ? "" : String(v);
    return /[";\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const content = [headers, ...rows].map((r) => r.map(escape).join(";")).join("\n");
  const blob = new Blob([`﻿${content}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}
