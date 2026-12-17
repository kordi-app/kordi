import { expect, test, type Page } from "@playwright/test";
import { triangleGlb } from "../../asset-studio/e2e/triangle-glb";

test("a game cookie cannot open the administrator console", async ({ page, baseURL }) => {
  await page.context().addCookies([{ url: baseURL, name: "kordi_at", value: "game-cookie-fixture" }]);
  const denied = await page.request.get("/api/admin/session");
  expect(denied.status()).toBe(401);
  expect(denied.headers()["cache-control"]).toContain("no-store");
  expect((await page.request.get("/api/admin/dashboard")).status()).toBe(401);
  expect((await page.request.get("/api/admin/players")).status()).toBe(401);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "관리자 로그인" })).toBeVisible();
  await expect(page.getByRole("searchbox")).toHaveCount(0);
});

async function signIn(page: Page, password = "fixture password only") {
  await page.getByLabel("이메일", { exact: true }).fill("root@example.test");
  await page.getByLabel("비밀번호", { exact: true }).fill(password);
  await page.getByRole("button", { name: "로그인", exact: true }).click();
}

test("invalid and cross-origin login attempts cannot open the administrator console", async ({ page }) => {
  const forged = await page.request.post("/api/auth/login", {
    headers: { Origin: "https://foreign.example.test" },
    form: { email: "root@example.test", password: "fixture password only" },
  });
  expect(forged.status()).toBe(403);
  await page.goto("/");
  await signIn(page, "wrong password fixture");
  await expect(page.getByRole("alert").filter({ hasText: "이메일 또는 비밀번호" })).toBeVisible();
  await expect(page.getByRole("searchbox")).toHaveCount(0);
});

test("the dashboard opens with real table semantics and supports sorting and pagination", async ({ page }, info) => {
  await page.setViewportSize({ width: 1280, height: 940 });
  await page.goto("/");
  const dashboardPayload = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/admin/dashboard" && response.ok());
  await signIn(page);
  expect((await dashboardPayload).headers()["cache-control"]).toContain("no-store");
  const visits = page.getByRole("region", { name: "비회원 3D 월드 방문" });
  await expect(visits).toContainText("오늘 방문0 회");
  await expect(visits).toContainText("최근 7일 방문14 회");
  await expect(visits).toContainText("누적 방문37 회");
  await visits.getByRole("button", { name: /^방문 선택/ }).click();
  await page.getByRole("menuitemradio", { name: /baddcafe/ }).click();
  const timeline = visits.getByRole("list", { name: "시간순 행동 기록" });
  await expect(timeline.getByRole("listitem")).toHaveCount(5);
  await expect(timeline).toContainText("종탑 워프석 활성화");
  await expect(timeline).toContainText("낚시 시작");
  const cookie = (await page.context().cookies()).find(({ name }) => name.endsWith("kordi-admin-session"));
  expect(cookie!.expires - Date.now() / 1000).toBeGreaterThan(6 * 86400);
  const summary = page.getByRole("region", { name: "가입 현황" });
  await expect(summary.getByText("전체 플레이어")).toBeVisible();
  await expect(summary).toContainText("22 명");
  const list = page.getByRole("region", { name: "플레이어", exact: true });
  const table = list.getByRole("table", { name: "플레이어 목록" });
  await expect(table.getByRole("columnheader", { name: "가입일 (KST)" })).toBeVisible();
  await expect(table.getByRole("row")).toHaveCount(21);
  await expect(table.getByRole("row").nth(1)).toContainText("찬란한화음");
  const field = list.getByRole("searchbox", { name: "닉네임 또는 유저 번호" });
  await expect(field).toHaveValue("");
  await page.screenshot({ path: info.outputPath("kordi-dashboard.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.querySelector(".kordi-ops")!.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: info.outputPath("kordi-dashboard-mobile.png") });
  await page.setViewportSize({ width: 1280, height: 940 });

  const detail = table.getByRole("button", { name: "물결연주자 상세 보기" });
  await detail.press("Enter");
  await expect(page.getByRole("heading", { name: "물결연주자" })).toBeFocused();
  await page.getByRole("button", { name: "플레이어 목록으로" }).press("Enter");
  await expect(detail).toBeFocused();

  const next = list.getByRole("button", { name: "다음" });
  await next.press("Enter");
  await expect(table.getByRole("row").nth(1)).toContainText("오후의건반");
  await expect(next).toBeFocused();
  await expect(next).toHaveAttribute("aria-disabled", "true");
  await list.getByRole("button", { name: "이전" }).press("Enter");
  await expect(table.getByRole("row").nth(1)).toContainText("찬란한화음");

  const order = list.getByRole("button", { name: /등록 순서/ });
  await order.press("Enter");
  await page.getByRole("menuitemradio", { name: "오래된 등록순" }).focus();
  await page.keyboard.press("Enter");
  await expect(order).toBeFocused();
  await expect(table.getByRole("row").nth(1)).toContainText("고요한밤");
  await expect(table.getByRole("columnheader", { name: "유저 번호" })).toHaveAttribute("aria-sort", "ascending");
  await field.fill("별빛");
  await field.press("Enter");
  await expect(list.getByRole("button", { name: /물결연주자/ })).toHaveCount(0);
  await expect(list.getByRole("button", { name: /별빛연주자/ })).toBeVisible();
  await list.getByRole("button", { name: "검색 지우기" }).click();
  await expect(list.getByRole("button", { name: /물결연주자/ })).toBeVisible();
  await expect(field).toHaveValue("");
});

test("the dedicated login creates an HttpOnly session and supports keyboard and mobile lookup", async ({ page }, info) => {
  await page.goto("/");
  await signIn(page);
  const field = page.getByRole("searchbox", { name: "닉네임 또는 유저 번호" });
  await expect(field).toBeVisible();
  const cookies = await page.context().cookies();
  expect(cookies.find((cookie) => cookie.name === "kordi-admin-session")?.httpOnly).toBe(true);
  expect(cookies.some((cookie) => cookie.name === "kordi-admin-nonce" || cookie.name === "kordi_at")).toBe(false);

  await field.fill("#abc");
  await field.press("Enter");
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByRole("alert").filter({ hasText: "#123 형식" })).toBeVisible();
  await field.fill("#17");
  await field.press("Enter");
  await page.getByRole("button", { name: /물결연주자/ }).press("Enter");
  await expect(page.getByRole("heading", { name: "물결연주자" })).toBeFocused();
  const portrait = page.getByRole("figure", { name: "물결연주자의 캐릭터 모습" });
  await expect(portrait.locator("canvas")).toBeVisible();
  // A mounted WebGL canvas may still be empty. Verify that the scene actually drew.
  await expect.poll(async () => {
    const screenshot = (await portrait.screenshot()).toString("base64");
    return page.evaluate(async (encoded) => {
      const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${encoded}`)).blob());
      const surface = document.createElement("canvas");
      surface.width = bitmap.width;
      surface.height = bitmap.height;
      const paint = surface.getContext("2d")!;
      paint.drawImage(bitmap, 0, 0);
      bitmap.close();
      const { data } = paint.getImageData(0, 0, surface.width, surface.height);
      let colorfulPixels = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2]) > 20) colorfulPixels++;
      }
      return colorfulPixels;
    }, screenshot);
  }, { timeout: 15_000 }).toBeGreaterThan(200);
  await expect(page.getByRole("heading", { name: "현재 장착" })).toHaveCount(0);
  await expect(page.getByRole("table", { name: "코드 반주" }).getByRole("row", { name: /팝 발라드/ })).toContainText("3마디");
  await expect(page.getByRole("table", { name: "코드표 읽기" }).getByRole("row", { name: /연습 전/ })).toContainText("1/3마디");
  await expect(page.getByRole("table", { name: "게임 최고 기록" }).getByRole("row", { name: /밤의 건반/ })).toContainText("27.462초");
  await expect(page.getByRole("table", { name: "최근 코드 퀴즈" })).toContainText("650점");
  await expect(page.getByRole("region", { name: "연주·연습 기록" })).toContainText("복습할 코드 3개");
  await expect(page.getByRole("region", { name: "월드 진행" })).toContainText("드럼 계곡");
  await expect(page.getByRole("row", { name: /호박빛 해마/ })).toBeVisible();
  await expect(page.getByRole("article", { name: "물결연주자" })).toContainText("82");
  await expect(page.getByRole("region", { name: "획득 아이템" })).toContainText("밀물 세일러복");
  await page.setViewportSize({ width: 1280, height: 940 });
  await page.screenshot({ path: info.outputPath("kordi-admin-desktop.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.querySelector(".kordi-ops")!.scrollWidth)).toBeLessThanOrEqual(390);

  await page.getByRole("button", { name: "플레이어 목록으로" }).click();
  await field.fill("#99");
  await field.press("Enter");
  await expect(page.getByRole("heading", { name: "관리자 로그인" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "물결연주자" })).toHaveCount(0);
});

test("same-origin logout revokes the admin session without accepting a cross-origin request", async ({ page }) => {
  await page.goto("/");
  await signIn(page);
  const logout = page.getByRole("button", { name: "로그아웃" });
  await expect(logout).toBeVisible();
  const forged = await page.request.post("/api/auth/logout", { headers: { Origin: "https://www.kordi.online" } });
  expect(forged.status()).toBe(403);
  await logout.click();
  await expect(page.getByRole("heading", { name: "관리자 로그인" })).toBeVisible();
  expect((await page.request.get("/api/admin/session")).status()).toBe(401);
});

test("a browser without WebGL can still read the player record", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
      apply(target, canvas, args) {
        return /^webgl2?$/.test(String(args[0])) ? null : Reflect.apply(target, canvas, args);
      },
    });
  });
  await page.goto("/");
  await signIn(page);
  await page.getByRole("button", { name: "물결연주자 상세 보기" }).click();
  await expect(page.getByRole("figure", { name: "물결연주자의 캐릭터 모습" })).toContainText("3D 캐릭터를 표시할 수 없어요");
  await expect(page.getByRole("table", { name: "게임 최고 기록" })).toBeVisible();
});

test("admin login opens the studio and every shared GLB download requires a studio session", async ({ page, browser }) => {
  const studioApi = "/api/admin/studio/preview";
  await page.goto("/studio");
  await expect(page).toHaveURL(/\?next=studio$/);
  expect((await page.request.get(studioApi)).status()).toBe(401);
  await signIn(page);
  await expect(page).toHaveURL(/\/studio$/);
  await expect(page.getByRole("heading", { name: "3D 검사소" })).toBeVisible();
  const menu = page.getByRole("navigation", { name: "운영 메뉴" });
  const dashboard = menu.getByRole("link", { name: "플레이어 대시보드" });
  const studio = menu.getByRole("link", { name: "3D 검사소" });
  await expect(studio).toHaveAttribute("aria-current", "page");
  await page.getByRole("button", { name: "작업 패널 접기" }).click();
  await expect(page.getByLabel("GLB 파일", { exact: true })).toBeHidden();
  await dashboard.press("Enter");
  await expect(dashboard).toHaveAttribute("aria-current", "page");
  await page.setViewportSize({ width: 390, height: 844 });
  await studio.press("Enter");
  await expect(studio).toHaveAttribute("aria-current", "page");
  await expect(page.getByLabel("GLB 파일", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.setViewportSize({ width: 1280, height: 940 });
  await expect(page).toHaveURL(/\/studio$/);
  const forged = await page.request.post(`${studioApi}?file=fixture.glb`, {
    headers: { Origin: "https://foreign.example.test", "Content-Type": "model/gltf-binary" },
    data: triangleGlb(),
  });
  expect(forged.status()).toBe(403);
  await page.getByLabel("GLB 파일", { exact: true }).setInputFiles({
    name: "테스트-모델.glb", mimeType: "model/gltf-binary", buffer: triangleGlb(),
  });
  await page.getByRole("button", { name: "검사소에 공유" }).click();
  await expect(page.getByRole("heading", { name: "테스트-모델" })).toBeVisible({ timeout: 12_000 });
  await expect(page.locator("canvas")).toBeVisible();
  await expect(page.getByText("3D 모델을 불러오는 중…")).toHaveCount(0, { timeout: 12_000 });
  const model = await page.getByRole("link", { name: "GLB 저장" }).getAttribute("href");
  expect(model).toMatch(new RegExp(studioApi));
  expect((await page.request.get(model!)).headers()["cache-control"]).toContain("no-store");

  const reviewer = await browser.newPage();
  try {
    const origin = new URL(page.url()).origin;
    expect((await reviewer.request.get(new URL(model!, origin).href)).status()).toBe(401);
    await reviewer.goto(origin);
    await reviewer.getByLabel("이메일", { exact: true }).fill("studio@example.test");
    await reviewer.getByLabel("비밀번호", { exact: true }).fill("fixture password only");
    await reviewer.getByRole("button", { name: "로그인", exact: true }).click();
    await expect(reviewer).toHaveURL(/\/studio$/);
    await expect(reviewer.getByText("검사소 전용", { exact: true })).toBeVisible();
    await expect(reviewer.getByRole("link", { name: "플레이어 대시보드" })).toHaveCount(0);
    expect((await reviewer.request.get(new URL("/api/admin/players", origin).href)).status()).toBe(403);
    const download = await reviewer.request.get(new URL(model!, origin).href);
    expect(download.status()).toBe(200);
    expect(await download.body()).toEqual(triangleGlb());
    await reviewer.getByRole("button", { name: "로그아웃" }).click();
    expect((await reviewer.request.get(new URL(model!, origin).href)).status()).toBe(401);
  } finally {
    await reviewer.close();
  }
});

test("a personal Codex draft can use a reference, be revised and explicitly shared", async ({ page }) => {
  const requests: { prompt: string; provider: string; model?: string; referenceJpeg?: string; previous?: { title: string } }[] = [];
  await page.route("http://127.0.0.1:6010/__studio/ai/**", async (route) => {
    if (new URL(route.request().url()).pathname.endsWith("/status")) return route.fulfill({ json: { status: "connected", providers: [
      { id: "codex", status: "connected", models: ["test-codex"] },
      { id: "claude", status: "connected", models: ["sonnet", "fable"] },
      { id: "meshy", status: "connected", models: ["meshy-7.5"] },
    ] } });
    if (route.request().postDataJSON().provider === "meshy") {
      requests.push(route.request().postDataJSON());
      return route.fulfill({ contentType: "model/gltf-binary", body: triangleGlb() });
    }
    requests.push(route.request().postDataJSON());
    await route.fulfill({ json: { ok: true, recipe: {
      kind: "assembled-prop", version: 1, title: requests.length === 1 ? "황동 램프" : "작은 램프",
      nodes: [{ id: 1, kind: "part", label: "받침", shape: "cylinder", finish: "metal", color: "#998844",
        transform: { position: [0,0,0], rotation: [0,0,0], scale: [1,1,1] } },
        { id: 12, kind: "part", label: "갓", shape: "lathe", finish: "metal", color: "#998844",
          segments: 32, profile: [[.12,.22],[.4,-.2],[.38,-.2],[.1,.22]],
          transform: { position: [0,1,0], rotation: [0,0,0], scale: [1,requests.length === 1 ? 1 : .8,1] } }],
    } } });
  });
  await page.goto("/studio");
  await signIn(page);
  await page.getByRole("button", { name: "AI로 만들기" }).click();
  const grid = page.getByRole("checkbox", { name: "바닥 격자" });
  await grid.uncheck();
  await expect(page.locator(".kordi-editor")).toHaveAttribute("data-grid", "false");
  await grid.check();
  await page.getByLabel("배경색").fill("#dadada");
  await expect(page.locator("output[for=scene-bg]")).toHaveText("#DADADA");
  await page.getByLabel("터미널 연결 코드").fill("fixture");
  await page.getByRole("button", { name: "AI 도구 연결" }).click();
  const model = page.getByRole("button", { name: /^모델 / });
  await model.click();
  await page.getByRole("menuitemradio", { name: "test-codex" }).click();
  await page.getByLabel("만들고 싶은 소품").fill("황동 램프 만들어줘");
  const image = await page.evaluate(() => document.createElement("canvas").toDataURL().split(",")[1]);
  await page.getByLabel("참고 사진 (선택)").setInputFiles({ name: "lamp.png", mimeType: "image/png", buffer: Buffer.from(image, "base64") });
  await expect(page.getByAltText("Codex에 보낼 참고 사진")).toBeVisible();
  await page.getByRole("button", { name: "3D 초안 생성" }).click();
  await expect(page.getByRole("heading", { name: "황동 램프" })).toBeVisible();
  const renderRoute = "http://127.0.0.1:6010/__studio/ai/render?*";
  await page.route(renderRoute, (route) => route.fulfill({ status: 409 }));
  const pending = page.waitForRequest(renderRoute);
  await page.getByRole("button", { name: "Full HD 렌더" }).click();
  const renderRequest = await pending;
  expect(renderRequest.headers().authorization).toBe("Bearer fixture");
  expect(renderRequest.postDataBuffer()?.toString("ascii", 0, 4)).toBe("glTF");
  await expect(page.getByText("다른 렌더가 진행 중이에요.")).toBeVisible();
  expect(requests[0]).toMatchObject({ provider: "codex", model: "test-codex", lathe: true });
  const provider = page.getByRole("button", { name: /^생성 도구 / });
  await provider.focus();
  await provider.press("Tab");
  await expect(model).toBeFocused();
  await provider.click();
  await page.getByRole("menuitemradio", { name: "Claude Code", exact: true }).click();
  await expect(model).toContainText("CLI 기본 모델");
  await model.click();
  await page.getByRole("menuitemradio", { name: "fable", exact: true }).click();
  expect(requests[0].referenceJpeg).toMatch(/^\/9j\//);
  await page.getByLabel("수정할 부분").fill("갓을 더 작게 해줘");
  await page.getByRole("button", { name: "초안 수정" }).click();
  await expect(page.getByRole("heading", { name: "작은 램프" })).toBeVisible();
  expect(requests[1]).toMatchObject({ provider: "claude", model: "fable" });
  expect(requests[1].previous?.title).toBe("황동 램프");
  await page.getByRole("button", { name: "초안 팀에 공유" }).click();
  await expect(page.getByText("모델을 공유했어요.", { exact: true }).filter({ visible: true })).toBeVisible();
  await provider.click();
  await page.getByRole("menuitemradio", { name: "Meshy", exact: true }).click();
  await model.click();
  await page.getByRole("menuitemradio", { name: "meshy-7.5", exact: true }).click();
  await page.getByLabel("만들고 싶은 소품").fill("구름 의자");
  await page.getByRole("button", { name: "3D 초안 생성" }).click();
  await expect(page.getByRole("heading", { name: "구름 의자" })).toBeVisible();
  expect(requests[2]).toMatchObject({ provider: "meshy", model: "meshy-7.5" });
  expect(requests[2].previous).toBeUndefined();
  await expect(page.getByRole("link", { name: "GLB 저장" })).toBeVisible();
  await page.getByRole("button", { name: "팀 모델", exact: true }).click();
  await expect(page.getByRole("heading", { name: "소품-작은 램프" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Full HD 렌더" })).toBeEnabled();
  await page.getByRole("button", { name: "작업 패널 접기" }).click();
  await expect(page.getByLabel("GLB 파일", { exact: true })).toBeHidden();
  await page.getByRole("button", { name: "작업 패널 열기" }).click();
  await expect(page.getByLabel("GLB 파일", { exact: true })).toBeVisible();
});

test("Meshy waits for a design choice and also accepts a photo as the shape", async ({ page }) => {
  const models: { shapeInput: unknown; referenceJpeg?: string }[] = [];
  let imageRequests = 0;
  await page.route("https://assets.meshy.ai/design-*.png", route => route.fulfill({
    contentType: "image/png", body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j/ZkAAAAASUVORK5CYII=", "base64"),
  }));
  await page.route("http://127.0.0.1:6010/__studio/ai/**", route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/status")) return route.fulfill({ json: { providers: [
      { id: "meshy", status: "connected", models: ["latest"], imageTo3D: true },
    ] } });
    if (path.endsWith("/concepts")) {
      imageRequests++;
      return route.fulfill({ json: { concepts: ["a", "b"].map(id => ({
        taskId: id, image: `https://assets.meshy.ai/design-${id}.png`, label: id,
      })) } });
    }
    models.push(route.request().postDataJSON());
    return route.fulfill({ contentType: "model/gltf-binary", body: triangleGlb() });
  });
  await page.goto("/studio");
  await signIn(page);
  await page.getByRole("button", { name: "AI로 만들기" }).click();
  await page.getByLabel("터미널 연결 코드").fill("fixture");
  await page.getByRole("button", { name: "AI 도구 연결" }).click();
  const prompt = page.getByLabel("만들고 싶은 소품");
  await prompt.fill("책상 램프");
  await page.getByRole("button", { name: "시안 2개 생성" }).click();
  const generate = page.getByRole("button", { name: "선택한 시안으로 3D 생성" });
  await expect(generate).toBeDisabled();
  await page.getByRole("radio").first().press("Space");
  await prompt.fill("탁상 조명");
  await expect(page.getByRole("radio")).toHaveCount(0);
  await page.getByRole("button", { name: "시안 2개 생성" }).click();
  await page.getByRole("radio").first().press("ArrowRight");
  await expect(page.getByRole("radio").last()).toBeChecked();
  expect(models).toHaveLength(0);
  await generate.click();
  await expect(page.getByRole("heading", { name: "탁상 조명" })).toBeVisible();
  expect(models[0].shapeInput).toEqual({ taskId: "b" });
  await expect(page.getByAltText("3D 생성에 사용한 원본 이미지")).toHaveAttribute("src", /design-b/);
  const png = await page.evaluate(() => document.createElement("canvas").toDataURL().split(",")[1]);
  await page.getByLabel("형상 기준 사진").setInputFiles({ name: "lamp.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  await page.getByRole("button", { name: "사진으로 3D 생성" }).click();
  await expect(page.getByRole("heading", { name: "사진 소품" })).toBeVisible();
  expect(models[1].shapeInput).toBe("photo");
  expect(models[1].referenceJpeg).toMatch(/^\/9j\//);
  expect(imageRequests).toBe(2);
});

test("studio library loads the deployed game assets, preserves a selection and detects a new code deployment", async ({ page }) => {
  await page.goto("/studio");
  await signIn(page);
  const tab = page.getByRole("button", { name: "에셋 라이브러리" });
  await tab.click();
  const search = page.getByRole("searchbox", { name: "에셋 검색" });
  await search.fill("koi.glb");
  const selected = page.getByRole("checkbox", { name: "비단잉어 선택" });
  await selected.check();
  await page.getByRole("button", { name: "비단잉어 열기" }).press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText(/TailSweep/)).toBeVisible({ timeout: 12000 });
  await expect(dialog.getByRole("button", { name: "Full HD 렌더" })).toBeDisabled();
  await dialog.getByRole("button", { name: "게임에서 보기" }).click();
  await expect(dialog.getByRole("button", { name: "왼쪽으로 돌려보기" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "팀 모델", exact: true }).click();
  await tab.click();
  await expect(selected).toBeChecked();
  await expect(page.getByRole("button", { name: "새 버전 열기" })).toHaveCount(0);
  await page.route("**/studio-catalog.json", async route => {
    const response = await route.fetch();
    await route.fulfill({ json: { ...await response.json(), build: "updated-code" } });
  });
  await page.getByRole("button", { name: "최신 확인" }).click();
  await expect(page.getByRole("button", { name: "새 버전 열기" })).toBeVisible();
  await expect(selected).toBeChecked();
});

test("studio keeps the shared preview sheet next to the list and scopes it to the library tab", async ({ page }, info) => {
  await page.goto("/studio");
  await signIn(page);
  await page.setViewportSize({ width: 1366, height: 860 });
  const tab = page.getByRole("button", { name: "에셋 라이브러리" });
  await tab.click();
  const renderer = page.getByRole("button", { name: /렌더 방식/ });
  await renderer.click();
  await expect(page.getByRole("menuitemradio", { name: /Cycles/ })).toHaveAttribute("aria-disabled", "true");
  await page.keyboard.press("Escape");
  const cards = page.getByRole("listitem").getByRole("button", { name: / 열기$/ });
  await cards.first().click();
  const sheet = page.getByRole("dialog");
  await expect(sheet).toHaveAttribute("aria-modal", "false");
  await cards.nth(1).click();
  await expect(sheet.getByText(/정점 색상/)).toBeVisible({ timeout: 12000 });
  await expect(cards.nth(1)).toHaveAttribute("aria-expanded", "true");
  await page.screenshot({ path: info.outputPath("library-drawer.png") });
  await sheet.getByRole("button", { name: "전체화면" }).click();
  await expect(sheet).toHaveCSS("width", "1366px");
  await expect(sheet).toHaveCSS("height", "860px");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "팀 모델", exact: true }).click();
  await expect(sheet).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await tab.click();
  await expect(sheet).toHaveAttribute("data-side", "bottom");
  await expect(sheet).toHaveCSS("width", "390px");
  await expect(sheet.getByText(/정점 색상/)).toBeVisible({ timeout: 12000 });
  await page.screenshot({ path: info.outputPath("library-mobile.png") });
  await sheet.getByRole("button", { name: "미리보기 닫기" }).click();
  await expect(cards.nth(1)).toBeFocused();
});
