import type { NextRequest } from "next/server";
import { adminConfig, apiFetch, privateHeaders, privateJson, sameOriginForm, sameOriginRead, validToken } from "../../../../../../server";
import { GLB_TYPE, isStudioFilename, isStudioRevision, MAX_PREVIEW_BYTES, STUDIO_PREVIEW_PATH, studioState } from "../../../../../../studio-api";

type Route = { params: Promise<{ revision?: string[] }> };

function authorize(request: NextRequest, write: boolean) {
  const config = adminConfig();
  if (!config) return privateJson({ message: "Studio API is not configured" }, 503);
  const validOrigin = write ? sameOriginForm(request, config.web) : sameOriginRead(request, config.web);
  if (!validOrigin) return privateJson({ message: "Wrong origin" }, 403);
  const token = request.cookies.get(config.sessionCookie)?.value;
  if (!validToken(token)) return privateJson({ message: "Admin login required" }, 401);
  return { api: config.api, headers: { Authorization: `Bearer ${token}` } };
}

async function boundedBody(request: NextRequest) {
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const item = await reader.read();
      if (item.done) break;
      size += item.value.byteLength;
      if (size > MAX_PREVIEW_BYTES) {
        void reader.cancel().catch(() => undefined);
        return null;
      }
      chunks.push(item.value);
    }
  } finally {
    reader.releaseLock();
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

export async function GET(request: NextRequest, { params }: Route) {
  const auth = authorize(request, false);
  if (auth instanceof Response) return auth;
  const segments = (await params).revision ?? [];
  const revision = segments[0];
  if (segments.length > 1 || (revision && !isStudioRevision(revision))) return privateJson({ message: "Not found" }, 404);
  try {
    const upstream = await apiFetch(auth.api, revision ? `${STUDIO_PREVIEW_PATH}/${revision}` : STUDIO_PREVIEW_PATH, {
      headers: auth.headers,
    });
    if (!upstream.ok) return privateJson({ message: "Studio request failed" }, upstream.status);
    if (!revision) return privateJson(studioState((await upstream.json()).data));
    if (upstream.headers.get("content-type") !== GLB_TYPE || !upstream.body) {
      return privateJson({ message: "Invalid GLB response" }, 502);
    }
    return new Response(upstream.body, {
      headers: { ...privateHeaders, "Content-Type": GLB_TYPE, "Cross-Origin-Resource-Policy": "same-origin",
        "Content-Disposition": upstream.headers.get("content-disposition") ?? "attachment" },
    });
  } catch {
    return privateJson({ message: "Studio API unavailable" }, 502);
  }
}

export async function POST(request: NextRequest, { params }: Route) {
  const auth = authorize(request, true);
  if (auth instanceof Response) return auth;
  if ((await params).revision?.length) return privateJson({ message: "Not found" }, 404);
  const file = request.nextUrl.searchParams.get("file");
  if (!file || !isStudioFilename(file) || request.headers.get("content-type") !== GLB_TYPE) {
    return privateJson({ message: "Invalid GLB request" }, 400);
  }
  if (Number(request.headers.get("content-length")) > MAX_PREVIEW_BYTES) {
    return privateJson({ message: "GLB too large" }, 413);
  }
  try {
    const body = await boundedBody(request);
    if (!body) return privateJson({ message: "GLB too large" }, 413);
    const query = new URLSearchParams({ file });
    const upstream = await apiFetch(auth.api, `${STUDIO_PREVIEW_PATH}?${query}`, {
      method: "POST", headers: { ...auth.headers, "Content-Type": GLB_TYPE }, body,
    });
    if (!upstream.ok) return privateJson({ message: "GLB upload failed" }, upstream.status);
    return privateJson((await upstream.json()).data);
  } catch {
    return privateJson({ message: "Studio API unavailable" }, 502);
  }
}
