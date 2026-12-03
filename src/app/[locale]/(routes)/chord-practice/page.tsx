import { cookies } from "next/headers";
import { AUTH_COOKIES } from "@/shared/config/auth";
import { localizedMetadata } from "@/shared/config/i18n/metadata";
import { ChordPracticeView } from "../client-only-views";

export const generateMetadata = localizedMetadata("chordPractice", "chordPracticeDescription");

export default async function Page({ searchParams }: { searchParams: Promise<{ mode?: string | string[]; resume?: string }> }) {
  const [cookieStore, { mode, resume }] = await Promise.all([cookies(), searchParams]);
  const signedIn = cookieStore.has(AUTH_COOKIES.ACCESS_TOKEN) || cookieStore.has(AUTH_COOKIES.REFRESH_TOKEN);
  return <ChordPracticeView signedIn={signedIn} quick={mode === "quick"} resume={resume === "1"} />;
}
