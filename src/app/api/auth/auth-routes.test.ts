import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { API_BASE_URL } from "@/shared/config/api";
import { AUTH_COOKIES } from "@/shared/config/auth";
import { GET as startLogin } from "./login/route";
import { GET as loginCallback } from "./callback/route";
import { POST as reissue } from "./reissue/route";

const { readCookie, post, readJson } = vi.hoisted(() => ({
  readCookie: vi.fn(),
  post: vi.fn(),
  readJson: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: readCookie }) }));
vi.mock("ky", () => ({ default: { post, create: vi.fn() } }));

const origin = "https://app.example";
const tokens = { accessToken: "new-access", refreshToken: "new-refresh" };

beforeEach(() => {
  vi.resetAllMocks();
  post.mockReturnValue({ json: readJson });
  readJson.mockResolvedValue({ data: tokens });
});

describe("Google login routes", () => {
  it("binds a one-time code exchange to the browser that started login", async () => {
    const start = startLogin(new NextRequest(`${origin}/api/auth/login?next=%2Fko%2Fpiano`));
    const redirect = new URL(start.headers.get("location")!);
    const nonceCookie = start.cookies.get(AUTH_COOKIES.LOGIN_NONCE)!;
    const nextCookie = start.cookies.get(AUTH_COOKIES.LOGIN_NEXT)!;

    expect(redirect.pathname).toBe("/oauth2/authorization/google");
    expect(redirect.searchParams.get("login_nonce")).toBe(nonceCookie.value);
    expect(nonceCookie.httpOnly).toBe(true);

    const request = new NextRequest(`${origin}/api/auth/callback?code=one-time-code`, {
      headers: { cookie: `${nonceCookie.name}=${nonceCookie.value}; ${nextCookie.name}=${nextCookie.value}` },
    });
    const response = await loginCallback(request);

    expect(post).toHaveBeenCalledWith(`${API_BASE_URL}/api/auth/exchange`, {
      json: { code: "one-time-code", nonce: nonceCookie.value },
    });
    expect(response.headers.get("location")).toBe(`${origin}/ko/piano`);
    expect(response.cookies.get(AUTH_COOKIES.ACCESS_TOKEN)).toMatchObject({
      value: tokens.accessToken,
      httpOnly: true,
    });
    expect(response.cookies.get(AUTH_COOKIES.REFRESH_TOKEN)).toMatchObject({
      value: tokens.refreshToken,
      httpOnly: true,
    });
    expect(response.cookies.get(AUTH_COOKIES.LOGIN_NONCE)?.value).toBe("");
  });

  it("rejects a callback without the browser's login nonce", async () => {
    const response = await loginCallback(new NextRequest(`${origin}/api/auth/callback?code=one-time-code`));

    expect(post).not.toHaveBeenCalled();
    expect(new URL(response.headers.get("location")!).searchParams.get("error")).toBe("login_failed");
    expect(response.cookies.has(AUTH_COOKIES.ACCESS_TOKEN)).toBe(false);
  });
});

describe("session renewal route", () => {
  it("exchanges the refresh cookie for new httpOnly cookies", async () => {
    readCookie.mockReturnValue({ value: "old-refresh" });
    const response = await reissue();

    expect(readCookie).toHaveBeenCalledWith(AUTH_COOKIES.REFRESH_TOKEN);
    expect(post).toHaveBeenCalledWith(`${API_BASE_URL}/api/auth/reissue`, {
      headers: { Authorization: "Bearer old-refresh" },
    });
    expect(await response.json()).toEqual({ success: true });
    expect(response.cookies.get(AUTH_COOKIES.REFRESH_TOKEN)).toMatchObject({
      value: tokens.refreshToken,
      httpOnly: true,
    });
  });

  it("clears the session cookies when renewal fails", async () => {
    readCookie.mockReturnValue({ value: "expired-refresh" });
    readJson.mockRejectedValue(new Error("Refresh failed"));
    const response = await reissue();

    expect(response.status).toBe(401);
    expect(response.cookies.get(AUTH_COOKIES.ACCESS_TOKEN)?.value).toBe("");
    expect(response.cookies.get(AUTH_COOKIES.REFRESH_TOKEN)?.value).toBe("");
  });
});
