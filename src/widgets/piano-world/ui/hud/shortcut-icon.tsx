import type { InventoryWindow } from "../hooks/use-world-controls";

export function ShortcutIcon({ kind }: { kind: InventoryWindow }) {
  return <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true" fill="none" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    {kind === "inventory" && <g stroke="#57371f">
      <rect x="13" y="3" width="10" height="9" rx="4" fill="#f6ba5a" />
      <rect x="3" y="17" width="30" height="13" rx="4" fill="#bb6939" />
      <rect x="6" y="7" width="24" height="25" rx="6" fill="#dd8745" />
      <path d="M6 14q0-7 7-7h10q7 0 7 7v2q-12 5-24 0Z" fill="#ffbc61" />
      <path d="M10 12q1-2 4-2h7" stroke="#ffe5a8" />
      <rect x="10" y="22" width="16" height="7" rx="2.5" fill="#f7aa54" />
      <rect x="15" y="15" width="6" height="6" rx="1.5" fill="#ffdf7a" />
    </g>}
    {kind === "equipment" && <g stroke="#263e56">
      <path d="m12 5-6 3-4 10 6 3 3-5-2 14q9 3 18 0l-2-14 3 5 6-3-4-10-6-3Z" fill="#609aca" />
      <path d="m4 14 6 3m22-3-6 3M10 27q8 2 16 0" stroke="#bde7f4" />
      <path d="M12 5q6-3 12 0l-6 12Z" fill="#224763" />
      <path d="m12 5 6 10-5 1-5-8Zm12 0-6 10 5 1 5-8Z" fill="#eeffff" />
      <path d="M18 16v14" />
      <path d="m18 13 3 4-3 4-3-4Z" fill="#ffcf55" />
    </g>}
    {kind === "guide" && <g stroke="#204a40" transform="rotate(9 18 18)">
      <rect x="6" y="5" width="24" height="27" rx="3" fill="#76b7a0" />
      <path d="M29 26H9q-5 3 0 5h20Z" fill="#fff0c1" />
      <path d="M6 29V7q0-4 4-4h20v23H10q-4 0-4 3Z" fill="#459580" />
      <path d="M11 4v21" stroke="#a3d9b7" />
      <path d="M14 15q4-7 10-2l3-2v8l-3-2q-6 5-10-2Z" strokeWidth="1.2" fill="#ffe7a0" />
      <circle cx="18" cy="15" r="1" fill="#204a40" stroke="none" />
      <path d="M20 28v6l3-2 3 2v-6" fill="#f2834f" strokeWidth="1.3" />
    </g>}
  </svg>;
}
