"use client";
import { formatDateTime } from "@/domain/labels";
import { ROLE_NAME } from "@/domain/permissions";
import type { HistoryEntry } from "@/domain/types";
import { Empty } from "./ui";

export function Timeline({ entries, limit }: { entries: HistoryEntry[]; limit?: number }) {
  const list = limit ? entries.slice(0, limit) : entries;
  if (list.length === 0) return <Empty>Sin movimientos registrados</Empty>;
  return (
    <ol className="relative ml-2 border-l-2 border-verde-200 pl-5">
      {list.map((h) => (
        <li key={h.id} className="relative mb-4 last:mb-0">
          <span aria-hidden="true" className="absolute -left-[1.65rem] top-1.5 h-3 w-3 rounded-full border-2 border-white bg-verde-700" />
          <p className="text-sm text-tinta-500">
            {formatDateTime(h.date)} · {h.user} ({ROLE_NAME[h.role]})
          </p>
          <p className="text-[15px] leading-snug text-tinta-900">{h.detail}</p>
          {h.reason && <p className="mt-0.5 text-[15px] italic text-tinta-700">Motivo: {h.reason}</p>}
        </li>
      ))}
    </ol>
  );
}
