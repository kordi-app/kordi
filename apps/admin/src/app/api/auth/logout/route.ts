import type { NextRequest } from "next/server";
import { adminConfig, apiFetch, privateJson, privateRedirect, sameOriginForm, validToken } from "../../../../server";

export async function POST(request: NextRequest) {
  const config = adminConfig();
  if (!config) return privateJson({ message: "Admin login is not configured" }, 503);
  if (!sameOriginForm(request, config.web)) {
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
