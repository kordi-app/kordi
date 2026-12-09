import type { NextRequest } from "next/server";
import { adminConfig, apiFetch, privateJson, privateRedirect, validToken } from "../../../../server";

export async function POST(request: NextRequest) {
  const config = adminConfig();
  if (!config) return privateJson({ message: "Admin login is not configured" }, 503);
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  // With no-referrer a browser can send Origin: null on a form navigation.
  // In that case accept only the browser's same-origin Fetch Metadata signal.
  const sameOrigin = (origin === config.web && (!site || site === "same-origin"))
    || (origin === "null" && site === "same-origin");
  if (!sameOrigin || request.nextUrl.origin !== config.web) {
    return privateJson({ message: "Wrong origin" }, 403);
  }
  const token = request.cookies.get(config.sessionCookie)?.value;
  if (validToken(token)) {
    await apiFetch(config.api, "/api/admin/auth/logout", {
      method: "POST", headers: { Authorization: `Bearer ${token}` },
    }).catch(() => undefined);
  }
  const response = privateRedirect(new URL("/", config.web));
  response.cookies.set(config.sessionCookie, "", { ...config.cookie, maxAge: 0 });
  return response;
}
