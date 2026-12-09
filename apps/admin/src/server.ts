import "server-only";
import { NextResponse } from "next/server";

const bearerShape = /^[A-Za-z0-9_-]{43}$/;
export const privateHeaders = { "Cache-Control": "private, no-store" };

function readOrigin(value: string | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value);
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (url.username || url.password || url.search || url.hash || url.pathname !== "/") return null;
    if (url.protocol !== "https:" && !(url.protocol === "http:" && loopback)) return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function adminConfig() {
  const dev = process.env.NODE_ENV === "development";
  const web = readOrigin(process.env.ADMIN_WEB_ORIGIN ?? (dev ? "http://localhost:3011" : undefined));
  const api = readOrigin(process.env.KORDI_API_ORIGIN ?? (dev ? "http://localhost:8080" : undefined));
  if (!web || !api || web === api) return null;
  const secure = web.startsWith("https:");
  const prefix = secure ? "__Host-" : "";
  return {
    web, api,
    nonceCookie: `${prefix}kordi-admin-nonce`,
    sessionCookie: `${prefix}kordi-admin-session`,
    cookie: { httpOnly: true, secure, sameSite: "lax" as const, path: "/" },
  };
}

export function validToken(value: unknown): value is string {
  return typeof value === "string" && bearerShape.test(value);
}

export function privateJson(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: privateHeaders });
}

export function privateRedirect(url: URL, status = 303) {
  return NextResponse.redirect(url, { status, headers: privateHeaders });
}

export function apiFetch(origin: string, pathname: string, init?: RequestInit) {
  return fetch(new URL(pathname, origin), {
    ...init, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10_000),
  });
}
