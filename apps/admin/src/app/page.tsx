import { AdminConsole } from "../console";

export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string | string[]; next?: string | string[] }> }) {
  const { error, next } = await searchParams;
  const loginError = error === "invalid" || error === "limited" || error === "unavailable" ? error : undefined;
  return <AdminConsole gameHref="https://www.kordi.online/ko" loginError={loginError} nextStudio={next === "studio"} />;
}
