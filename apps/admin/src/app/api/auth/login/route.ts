import type { NextRequest } from "next/server";
import { adminConfig, apiFetch, privateJson, privateRedirect, sameOriginForm, validToken } from "../../../../server";

// The root password check is deliberately CPU-intensive on the shared API VM.
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const config = adminConfig();
  if (!config) return privateJson({ message: "Admin login is not configured" }, 503);
  if (!sameOriginForm(request, config.web)) return privateJson({ message: "Wrong origin" }, 403);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/x-www-form-urlencoded" ||
      Number(request.headers.get("content-length")) > 4096) {
    return privateJson({ message: "Invalid login request" }, 400);
  }

  const form = await request.formData().catch(() => null);
  const email = form?.get("email");
  const password = form?.get("password");
  const destination = new URL("/", config.web);
  const fail = (reason: "invalid" | "limited" | "unavailable") => {
    destination.searchParams.set("error", reason);
    return privateRedirect(destination);
  };
  if (typeof email !== "string" || email.length > 254 || typeof password !== "string" || password.length > 256) {
    return fail("invalid");
  }

  try {
    const upstream = await apiFetch(config.api, "/api/admin/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    }, 55_000);
    if (upstream.status === 401) return fail("invalid");
    if (upstream.status === 429) return fail("limited");
    if (!upstream.ok) return fail("unavailable");
    const { data } = await upstream.json();
    if (!validToken(data?.token) || !Number.isInteger(data.expiresIn) || data.expiresIn <= 0) return fail("unavailable");
    const response = privateRedirect(destination);
    response.cookies.set(config.sessionCookie, data.token, {
      ...config.cookie, maxAge: Math.min(data.expiresIn, 30 * 60),
    });
    return response;
  } catch {
    return fail("unavailable");
  }
}
