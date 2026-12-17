import { useId } from "react";
import type { Potion } from "../../lib/neon-fishing";

export function PotionArt({ item, size = 60 }: { item: Potion; size?: number }) {
  const id = useId();
  const red = item === "health";
  const glass = red
    ? "M24 17v6C6 32 9 58 32 58s26-26 8-35v-6Z"
    : "M24 17v7L13 38l7 16 12 5 12-5 7-16-11-14v-7Z";
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden>
      <defs>
        <clipPath id={id}>
          <path d={glass} />
        </clipPath>
        <radialGradient id={id + "ink"} cx=".35" cy=".22" r=".77">
          <stop stopColor={red ? "#ffb688" : "#8ff6ff"} />
          <stop offset=".58" stopColor={red ? "#eb4053" : "#3380ea"} />
          <stop offset="1" stopColor={red ? "#83192e" : "#323389"} />
        </radialGradient>
      </defs>
      <path d="M23 5Q32 2 41 5l-2 13H25Z" fill="#a75e31" stroke="#724323" strokeWidth="1.6" />
      <path d="M25 6h14" stroke="#f6c787" strokeWidth="3" strokeLinecap="round" />
      <path d={glass} fill="#648493" fillOpacity=".45" />
      <g clipPath={`url(#${id})`}>
        <path
          d="M10 35Q21 29 32 34T55 32V60H10Z"
          fill={`url(#${id}ink)`}
          stroke={red ? "#ffbbaa" : "#c6f5ff"}
          strokeWidth="1.5"
        />
        <path
          d="M25 26Q15 35 20 45"
          fill="none"
          stroke="#fff"
          strokeWidth="3"
          opacity=".72"
          strokeLinecap="round"
        />
        <circle cx="41" cy="43" r="2" fill="#fff5cc" />
      </g>
      <path d={glass} fill="none" stroke="#e0f5ff" strokeWidth="2" />
      <rect x="20" y="13" width="24" height="7" rx="3" fill="#c7863a" stroke="#ffe2a4" strokeWidth="1.6" />
      <path d="M32 18l3 6 5 2-5 2-3 7-3-7-5-2 5-2Z" fill="#fff2b6" stroke="#b47637" />
    </svg>
  );
}
