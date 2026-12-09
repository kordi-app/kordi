import type { NextRequest } from "next/server";
import { adminConfig, apiFetch, privateJson, privateRedirect, validToken } from "../../../../server";

export async function GET(request: NextRequest) {
  const config = adminConfig();
  if (!config) return privateJson({ message: "Admin login is not configured" }, 503);
  if (request.nextUrl.origin !== config.web) return privateJson({ message: "Wrong callback origin" }, 400);
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const nonce = request.cookies.get(config.nonceCookie)?.value;
  const destination = new URL("/", config.web);
  let error: string | undefined;
  let session: { token: string; expiresIn: number } | undefined;

  if (validToken(code) && validToken(nonce)) {
    try {
      const response = await apiFetch(config.api, "/api/admin/auth/exchange", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, nonce }),
      });
      if (!response.ok) error = response.status === 403 ? "forbidden" : "login_failed";
      else {
        const data = (await response.json()).data;
        if (validToken(data?.token) && Number.isInteger(data.expiresIn) && data.expiresIn > 0) session = data;
        else error = "login_failed";
      }
    } catch {
      error = "unavailable";
    }
  } else {
    error = searchParams.get("error") === "forbidden" ? "forbidden" : "login_failed";
  }

  if (error) destination.searchParams.set("error", error);
  const response = privateRedirect(destination);
  response.cookies.set(config.nonceCookie, "", { ...config.cookie, maxAge: 0 });
  if (session) response.cookies.set(config.sessionCookie, session.token, {
    ...config.cookie, maxAge: Math.min(session.expiresIn, 30 * 60),
  });
  return response;
}
