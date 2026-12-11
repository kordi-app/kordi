import type { SVGProps } from "react";

export function JumpIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <circle cx="14" cy="4" r="2" fill="currentColor" stroke="none" />
      <path d="m5 9 4 1 4-3 4 1 3-4M13 7l-2 6 5-1 2 4m-7-3-3 4-4-2M3 21h7" />
    </svg>
  );
}
