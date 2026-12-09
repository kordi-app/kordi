import { AdminConsole } from "../console";

export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string | string[] }> }) {
  const { error } = await searchParams;
  const loginError = error === "forbidden" || error === "login_failed" || error === "unavailable" ? error : undefined;
  return <AdminConsole loginHref="/api/auth/login" gameHref="https://www.kordi.online/ko" loginError={loginError} />;
}
