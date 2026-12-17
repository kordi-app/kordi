"use client";

import dynamic from "next/dynamic";
import { AdminNavigation } from "./admin-navigation";
import { AdminHeader } from "./admin-header";
import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Box, Boxes, PanelLeftClose, PanelLeftOpen, Sparkles } from "lucide-react";
import { GLB_TYPE, isStudioFilename, MAX_PREVIEW_BYTES, STUDIO_BRIDGE, STUDIO_PREVIEW_PATH, studioState, type StudioModel, type StudioState } from "./studio-api";
import "./admin.css";

const ModelPreview = dynamic(
  () => import("@/widgets/piano-world/studio-preview").then((module) => module.StudioModelPreview),
  { ssr: false, loading: () => <p role="status">3D 뷰어를 불러오는 중이에요.</p> },
);

const Library = dynamic(
  () => import("@/widgets/piano-world/studio-preview").then((module) => module.StudioLibrary),
  { ssr: false, loading: () => <p role="status">에셋 라이브러리를 불러오는 중이에요.</p> },
);

const Generator = dynamic(() => import("./studio-generator"), { ssr: false });

export function StudioUnavailable() {
  return <main className="kordi-ops kordi-ops-main">
    <h1>3D 검사소</h1>
    <p role="status">검사소에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.</p>
    <Button type="button" variant="outline" onClick={() => window.location.reload()}>다시 시도</Button>
  </main>;
}

export function AdminStudio({ initial, libraryOpen = false }: { initial: StudioState; libraryOpen?: boolean }) {
  const [pairingCode, setPairingCode] = useState("");
  const [mode, setMode] = useState<"team" | "ai" | "library">(libraryOpen ? "library" : "team");
  const [libraryVisited, setLibraryVisited] = useState(libraryOpen);
  const creating = mode === "ai";
  const [canvas, setCanvas] = useState({ background: "#f5f5f5", grid: true });
  const [sidebar, setSidebar] = useState(true);
  const [visited, setVisited] = useState(false);
  const [snapshot, setSnapshot] = useState<StudioModel | null>(initial.snapshot);
  const [shareFrom, setShareFrom] = useState<"team" | "draft">("team");
  const [upload, setUpload] = useState<"idle" | "pending" | "done">("idle");
  const [error, setError] = useState("");
  const [connectionLost, setConnectionLost] = useState(false);
  const generation = useRef(0);
  const posting = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    let timer: number;
    async function sync() {
      const requestGeneration = generation.current;
      try {
        if (document.visibilityState !== "visible") return;
        const response = await fetch(STUDIO_PREVIEW_PATH, { cache: "no-store", signal: controller.signal });
        if (response.status === 401 || response.status === 403) {
          setSnapshot(null);
          window.location.replace("/?next=studio");
          return;
        }
        if (!response.ok) throw new Error("Studio request failed");
        const next = studioState(await response.json());
        if (!controller.signal.aborted && requestGeneration === generation.current && !posting.current) {
          setSnapshot((previous) => previous?.revision === next.snapshot?.revision ? previous : next.snapshot);
          setConnectionLost(false);
        }
      } catch {
        if (!controller.signal.aborted) setConnectionLost(true);
      } finally {
        if (!controller.signal.aborted) timer = window.setTimeout(() => void sync(), 8000);
      }
    }
    timer = window.setTimeout(() => void sync(), 8000);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, []);

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const file = new FormData(form).get("model");
    await share(file, form);
  }

  async function share(file: FormDataEntryValue | null, form?: HTMLFormElement) {
    if (posting.current) return;
    setShareFrom(form ? "team" : "draft");
    setUpload("idle");
    setError("");
    if (!(file instanceof File) || !file.size || !isStudioFilename(file.name)) {
      setError("파일 이름을 확인하고 GLB(.glb)를 선택해 주세요.");
      return;
    }
    if (file.size > MAX_PREVIEW_BYTES) {
      setError("4MB 이하 GLB를 선택해 주세요.");
      return;
    }

    posting.current = true;
    generation.current++;
    setUpload("pending");
    try {
      const query = new URLSearchParams({ file: file.name });
      const response = await fetch(`${STUDIO_PREVIEW_PATH}?${query}`, {
        method: "POST", headers: { "Content-Type": GLB_TYPE }, body: file,
      });
      if (response.status === 401 || response.status === 403) {
        setSnapshot(null);
        window.location.replace("/?next=studio");
        return;
      }
      if (response.status === 400 || response.status === 415) {
        setError("텍스처와 메시가 파일 안에 들어 있는 GLB를 올려 주세요.");
        setUpload("idle");
        return;
      }
      if (response.status === 413) {
        setError("4MB 이하 GLB를 선택해 주세요.");
        setUpload("idle");
        return;
      }
      if (!response.ok) throw new Error("Studio upload failed");
      const result = studioState({ snapshot: await response.json(), root: initial.root });
      if (!result.snapshot) throw new Error("Missing model after upload");
      generation.current++;
      setSnapshot(result.snapshot);
      setUpload("done");
      form?.reset();
    } catch {
      setError("모델을 올리지 못했어요. 다시 시도해 주세요.");
      setUpload("idle");
    } finally {
      posting.current = false;
    }
  }

  function selectMode(next: typeof mode) {
    if (next === "ai") setVisited(true);
    if (next === "library") setLibraryVisited(true);
    const url = new URL(window.location.href);
    if (next === "library") url.searchParams.set("view", "library");
    else url.searchParams.delete("view");
    window.history.replaceState(null, "", url);
    setMode(next);
    setSidebar(true);
  }

  const viewportSettings = <section className="kordi-editor-inspector" aria-label="뷰포트 설정">
    <h2>뷰포트</h2>
    <fieldset>
      <legend>장면</legend>
      <label className="kordi-editor-setting" htmlFor="scene-bg">배경색
        <span><input id="scene-bg" type="color" value={canvas.background}
          onChange={(event) => setCanvas({ ...canvas, background: event.target.value })} />
          <output htmlFor="scene-bg">{canvas.background.toUpperCase()}</output></span>
      </label>
    </fieldset>
    <fieldset>
      <legend>보기 설정</legend>
      <label className="kordi-editor-setting" htmlFor="scene-grid">바닥 격자
        <input id="scene-grid" type="checkbox" checked={canvas.grid}
          onChange={(event) => setCanvas({ ...canvas, grid: event.target.checked })} />
      </label>
    </fieldset>
  </section>;

  return <div className="kordi-ops">
    <AdminHeader>
      <div className="kordi-ops-operator">
        <span className="kordi-ops-role">{initial.root ? "루트 관리자" : "검사소 전용"}</span>
        <form action="/api/auth/logout" method="post"><Button type="submit" size="sm" variant="ghost">로그아웃</Button></form>
      </div>
    </AdminHeader>
    <div className={initial.root ? "kordi-ops-workspace" : undefined}>
      {initial.root && <AdminNavigation current="/studio" />}
      <main className="kordi-editor" data-grid={canvas.grid} style={{ "--editor-canvas": canvas.background } as CSSProperties} data-sidebar={sidebar ? "open" : "closed"}>
        <header className="kordi-editor-bar">
          <div className="kordi-editor-brand">
            <h1>3D 검사소</h1>
            {mode !== "library" && <Button size="icon-sm" variant="ghost" aria-label={sidebar ? "작업 패널 접기" : "작업 패널 열기"}
              aria-expanded={sidebar} onClick={() => setSidebar(open => !open)}>
              {sidebar ? <PanelLeftClose /> : <PanelLeftOpen />}
            </Button>}
          </div>
          <div role="group" aria-label="검사소 작업" className="kordi-editor-modes">
            <Button size="sm" variant="ghost" aria-pressed={mode === "team"} onClick={() => selectMode("team")}>
              <Box />팀 모델</Button>
            <Button size="sm" variant="ghost" aria-pressed={creating}
              onClick={() => selectMode("ai")}><Sparkles />AI로 만들기</Button>
            <Button size="sm" variant="ghost" aria-pressed={mode === "library"} onClick={() => selectMode("library")}>
              <Boxes />에셋 라이브러리</Button>
          </div>
        </header>
        <div className="kordi-editor-content">
          {connectionLost && <p role="status" className="kordi-editor-status">검사소에 다시 연결하는 중이에요.</p>}
          {visited && <div hidden={!creating}><Generator onPair={setPairingCode} canvas={canvas} onShare={share} sharing={upload === "pending"}>{creating && viewportSettings}</Generator>
            {shareFrom === "draft" && error && <p role="alert">{error}</p>}
            {shareFrom === "draft" && upload === "done" && <p role="status">모델을 공유했어요.</p>}
          </div>}
          {libraryVisited && <div hidden={mode !== "library"}>
            <Library locale="ko" active={mode === "library"} bridge={{ url: STUDIO_BRIDGE, code: pairingCode }} build={process.env.NEXT_PUBLIC_STUDIO_BUILD} />
          </div>}
          <div hidden={mode !== "team"}><div className="kordi-ops-studio">
            <section className="kordi-ops-block kordi-ops-upload" aria-labelledby="studio-upload-title">
              <h2 id="studio-upload-title">모델 공유</h2>
              <form className="grid gap-2" onSubmit={(event) => void publish(event)} aria-busy={upload === "pending"}>
                <label htmlFor="studio-glb">GLB 파일</label>
                <Input id="studio-glb" type="file" name="model" accept=".glb,model/gltf-binary" required
                  aria-invalid={shareFrom === "team" && !!error} aria-describedby={shareFrom === "team" && error ? "studio-file-help studio-upload-error" : "studio-file-help"}
                  onChange={() => { setError(""); if (!posting.current) setUpload("idle"); }} />
                <p id="studio-file-help" className="kordi-ops-muted">
                  4MB 이하 GLB를 선택하세요. 공유하면 팀 화면의 모델만 바뀌고 게임 에셋은 그대로예요.
                </p>
                {shareFrom === "team" && error && <p id="studio-upload-error" role="alert" className="text-destructive">{error}</p>}
                <div><Button type="submit" disabled={upload === "pending"}>{upload === "pending" ? "공유하는 중…" : "검사소에 공유"}</Button></div>
                {shareFrom === "team" && upload !== "idle" && <p role="status">{upload === "done" ? "모델을 공유했어요." : "GLB를 업로드하고 있어요."}</p>}
              </form>
              {mode === "team" && viewportSettings}
            </section>
            <div className="kordi-ops-preview">
              {snapshot ? <ModelPreview bridge={{ url: STUDIO_BRIDGE, code: pairingCode }} key={snapshot.revision}
                snapshot={{ ...snapshot, label: snapshot.file.replace(/\.glb$/i, "") }} locale="ko"
                editorCanvas={canvas} modelUrl={`${STUDIO_PREVIEW_PATH}/${snapshot.revision}`} />
                : <p className="kordi-ops-block" role="status">아직 공유한 모델이 없어요.</p>}
            </div>
          </div></div>
        </div>
      </main>
    </div>
  </div>;
}
