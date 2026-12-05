const paths = {
  bowl: "M2 12h20a10 10 0 0 1-20 0ZM9 21h6M12 11V8M12 8Q5 9 5 3q6 0 7 5ZM12 7q0-6 8-6-1 7-8 6Z",
  play: "M7 4v16l13-8z",
  pause: "M7 5v14M17 5v14",
  model: "M10 3h4v4h-4zM12 7v4M5 16v-5h14v5M3 16h4v4H3zM17 16h4v4h-4z",
  scatter: "M3 3v18h18M7 14h.6v.6H7zM10 9h.6v.6H10zM13 12h.6v.6H13zM16 6h.6v.6H16zM19 8h.6v.6H19z",
  policy: "M2 9l10-6 10 6H2ZM5 12v6M10 12v6M14 12v6M19 12v6M2 21h20",
  search: "M10 3a7 7 0 1 0 .01 0 M15 15l6 6",
  external: "M5 19 19 5M7 5h12v12",
  matrix: "M3 4h18v16H3zM3 9h18M3 15h18M9 9v11M15 9v11",
  overview: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  map: "M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3zM9 2v17M15 5v17",
  sites: "M3 10L5 4h14l2 6M3 10a3 3 0 0 0 6 0a3 3 0 0 0 6 0a3 3 0 0 0 6 0H3ZM5 13v8h14v-8M10 21v-6h4v6",
  children:
    "M3 21v-2a6 6 0 0 1 6-6h1a6 6 0 0 1 6 6v2M9.5 3a3.5 3.5 0 1 0 .01 0M16 3.5a3.5 3.5 0 0 1 0 6.6M17 13.5a6 6 0 0 1 4 5.7V21",
  households: "M2 11l10-9 10 9M5 9v12h14V9M10 21v-7h4v7",
  trends: "M3 3v18h18M6 15l5-5 4 3 6-7",
  quality: "M12 2L4 5v6c0 6 4 9 8 11 4-2 8-5 8-11V5zM8 12l3 3 5-6",
  entry: "M17 4h3v18H4V4h3M8 2h8v5H8zM12 11v7M8.5 14.5h7",
  measure: "M2 12h5l3-9 4 18 3-9h5",
  survey: "M17 4h3v17H4V4h3M8 2h8v5H8zM8 14l2.5 2.5 5-5",
  expand: "M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6",
  filter: "M3 7h6m4 0h8M3 17h11m4 0h3M9 4v6m6 4v6",
  down: "M6 9l6 6 6-6",
  download: "M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",
  plus: "M12 4v16M4 12h16",
  minus: "M4 12h16",
  right: "M9 5l7 7-7 7",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  back: "M20 12H4m6-6-6 6 6 6",
  close: "M5 5l14 14M19 5 5 19",
  menu: "M3 5h18M3 12h18M3 19h18",
  pin: "M12 22s8-9 8-14a8 8 0 0 0-16 0c0 5 8 14 8 14ZM12 6a2.5 2.5 0 1 0 .01 0",
  layers: "M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5",
  leaf: "M6 18C-1 5 15 5 21 3c1 14-6 19-15 15ZM3 21l12-11",
  info: "M12 2a10 10 0 1 0 .01 0M12 11v6M12 7v.3",
  database: "M4 6a8 3 0 1 0 16 0a8 3 0 1 0-16 0v12a8 3 0 0 0 16 0V6M4 12a8 3 0 0 0 16 0",
  reset: "M3 4v6h6M3.5 10a9 9 0 1 1 1 7",
  clock: "M12 2a10 10 0 1 0 .01 0M12 6v6l4 2",
  calendar: "M3 5h18v16H3zM3 10h18M8 3v4M16 3v4",
  check: "M4 12l5 5L20 6",
  target: "M12 5a7 7 0 1 0 .01 0M12 2v4M12 18v4M2 12h4M18 12h4M12 11.5v1",
} as const;
export type SymbolName = keyof typeof paths;
export function Icon({ name, size = 19 }: { name: SymbolName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}
