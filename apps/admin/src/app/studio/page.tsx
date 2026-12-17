import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { adminConfig, apiFetch, validToken } from "../../server";
import { STUDIO_PREVIEW_PATH, studioState } from "../../studio-api";
import { AdminStudio, StudioUnavailable } from "../../studio";

export const metadata = { title: "3D 검사소 | Kordi 운영" };

export default async function Page({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const config = adminConfig();
  if (!config) return <StudioUnavailable />;
  const token = (await cookies()).get(config.sessionCookie)?.value;
  if (!validToken(token)) redirect("/?next=studio");

  const response = await apiFetch(config.api, STUDIO_PREVIEW_PATH, {
    headers: { Authorization: `Bearer ${token}` },
  }).catch(() => null);
  if (response?.status === 401 || response?.status === 403) redirect("/?next=studio");
  if (!response?.ok) return <StudioUnavailable />;
  const state = await response.json().then((value) => studioState(value.data)).catch(() => null);
  return state ? <AdminStudio initial={state} libraryOpen={(await searchParams).view === "library"} /> : <StudioUnavailable />;
}
