import { cookies } from "next/headers";
import { AUTH_COOKIES } from "@/shared/config/auth";
import { localizedMetadata } from "@/shared/config/i18n/metadata";
import { RankingPage } from "@/views/ranking";

export const generateMetadata = localizedMetadata("ranking");

export default async function Page({ searchParams }: { searchParams: Promise<{ friends?: string | string[] }> }) {
  const [session, { friends }] = await Promise.all([cookies(), searchParams]);
  return <RankingPage isSignedIn={session.has(AUTH_COOKIES.ACCESS_TOKEN)}
    friendsDifficulty={typeof friends === "string" ? friends : undefined} />;
}
