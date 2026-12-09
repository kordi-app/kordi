import type { Metadata } from "next";
import type { ReactNode } from "react";
import "../standalone.css";

export const metadata: Metadata = {
  title: "운영 콘솔 | Kordi",
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="ko"><body className="min-h-dvh">{children}</body></html>;
}
