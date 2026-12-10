import Link from "next/link";
import { Box, LayoutDashboard } from "lucide-react";

const sections = [
  { href: "/", label: "플레이어 대시보드", icon: LayoutDashboard },
  { href: "/studio", label: "3D 검사소", icon: Box },
] as const;

export function AdminNavigation({ current }: { current: typeof sections[number]["href"] }) {
  return <nav aria-label="운영 메뉴" className="kordi-ops-nav">
    {sections.map(({ href, label, icon: Icon }) => (
      <Link key={href} href={href} prefetch={false} aria-current={current === href ? "page" : undefined}>
        <Icon size={17} strokeWidth={1.7} aria-hidden="true" />{label}
      </Link>
    ))}
  </nav>;
}
