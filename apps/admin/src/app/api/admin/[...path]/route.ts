import type { NextRequest } from "next/server";
import { adminConfig, apiFetch, privateJson, sameOriginRead, validToken } from "../../../../server";

export async function GET(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const config = adminConfig();
  if (!config) return privateJson({ message: "Admin API is not configured" }, 503);
  if (!sameOriginRead(request, config.web)) {
    return privateJson({ message: "Wrong origin" }, 403);
  }
  const token = request.cookies.get(config.sessionCookie)?.value;
  if (!validToken(token)) return privateJson({ message: "Admin login required" }, 401);

  const path = (await params).path;
  const route = path.join("/");
  const guestHistory = path.length === 2 && path[0] === "guest-visits" &&
    /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(path[1]);
  if (!guestHistory && !(path.length === 1 && (route === "session" || route === "dashboard" || route === "players" || route === "guest-visits")) &&
    !(path.length === 2 && /^players\/[1-9]\d{0,18}$/.test(route))) {
    return privateJson({ message: "Not found" }, 404);
  }
  const search = new URLSearchParams();
  if (route === "players") {
    for (const key of ["name", "cursor", "order"]) {
      const value = request.nextUrl.searchParams.get(key);
      if (value !== null) search.set(key, value);
    }
  }
  if (guestHistory || route === "guest-visits") {
    const key = guestHistory ? "after" : "before";
    const value = request.nextUrl.searchParams.get(key);
    if (value !== null) search.set(key, value);
  }
  const query = search.size ? `?${search}` : "";
  try {
    const response = await apiFetch(config.api, `/api/admin/${route}${query}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) {
      const result = privateJson({ message: "Admin request failed" }, response.status);
      if (response.status === 401) {
        result.cookies.set(config.sessionCookie, "", { ...config.cookie, maxAge: 0 });
      }
      return result;
    }
    return privateJson((await response.json()).data ?? null);
  } catch {
    return privateJson({ message: "Admin API unavailable" }, 502);
  }
}
