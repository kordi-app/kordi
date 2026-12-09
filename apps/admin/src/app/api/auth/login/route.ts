import { randomBytes } from "node:crypto";
import type { NextRequest } from "next/server";
import { adminConfig, privateJson, privateRedirect } from "../../../../server";

export function GET(request: NextRequest) {
  const config = adminConfig();
  if (!config) return privateJson({ message: "Admin login is not configured" }, 503);
  if (request.nextUrl.origin !== config.web) return privateRedirect(new URL("/api/auth/login", config.web));

  const nonce = randomBytes(32).toString("base64url");
  const authorize = new URL("/oauth2/authorization/admin-google", config.api);
  authorize.searchParams.set("login_nonce", nonce);
  const response = privateRedirect(authorize);
  response.cookies.set(config.nonceCookie, nonce, { ...config.cookie, maxAge: 5 * 60 });
  return response;
}
