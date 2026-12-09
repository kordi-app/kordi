import { localizedMetadata } from "@/shared/config/i18n/metadata";
import { cookies } from "next/headers";
import { AUTH_COOKIES } from "@/shared/config/auth";
import { ChordQuizView } from "../client-only-views";

export const generateMetadata = localizedMetadata("chordQuiz", "chordQuizDescription");

export default async function Page() {
  const session = await cookies();
  return <ChordQuizView isSignedIn={session.has(AUTH_COOKIES.ACCESS_TOKEN)} />;
}
