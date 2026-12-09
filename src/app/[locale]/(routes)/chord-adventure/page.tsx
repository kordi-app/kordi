import { localizedMetadata } from "@/shared/config/i18n/metadata";
import { cookies } from "next/headers";
import { AUTH_COOKIES } from "@/shared/config/auth";
import { ChordAdventureView } from "../client-only-views";

export const generateMetadata = localizedMetadata("chordAdventure", "chordAdventureDescription");

export default async function Page() {
  const session = await cookies();
  return <ChordAdventureView isSignedIn={session.has(AUTH_COOKIES.ACCESS_TOKEN)} />;
}
