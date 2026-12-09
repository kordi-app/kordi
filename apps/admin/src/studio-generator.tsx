"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Textarea } from "@/shared/ui/textarea";
import { AI_PROMPT_LIMIT, buildPropObject, disposeGeneratedModel, encodeModel, parsePropRecipe,
  StudioModelPreview, type PropRecipe, type StudioSnapshot } from "@/widgets/piano-world/studio-preview";
import { GLB_TYPE } from "./studio-api";

const bridge = "http://127.0.0.1:6010/__studio/ai/";
const failure: Record<string, string> = {
  busy: "다른 모델을 생성하고 있어요. 잠시 후 다시 시도해 주세요.",
  "timed-out": "생성 시간이 초과됐어요. 요청을 줄여 다시 시도해 주세요.",
  "invalid-result": "초안을 읽을 수 없어요. 소품의 모양을 좀 더 구체적으로 설명해 주세요.",
  "signed-out": "터미널에서 codex login을 실행한 뒤 다시 연결해 주세요.",
};

async function referenceImage(file: File) {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 8 * 1024 * 1024) {
    throw new Error("8MB 이하 PNG, JPG, WebP 사진을 선택해 주세요.");
  }
  const bitmap = await createImageBitmap(file);
  try {
    const ratio = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("이미지를 열 수 없어요.");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", .8);
  } finally { bitmap.close(); }
}

type Draft = { recipe: PropRecipe; file: File; url: string; snapshot: StudioSnapshot };

export default function StudioGenerator({ onShare, sharing, canvas }: {
  canvas: { background: string; grid: boolean };
  onShare: (file: File) => Promise<void>; sharing: boolean;
}) {
  const [code, setCode] = useState("");
  const [connected, setConnected] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [photo, setPhoto] = useState("");
  const [draft, setDraft] = useState<Draft>();
  const [history, setHistory] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const job = useRef<AbortController | null>(null);
  const photoVersion = useRef(0);
  const [reading, setReading] = useState(false);
  useEffect(() => () => { job.current?.abort(); photoVersion.current++; }, []);
  useEffect(() => () => { if (draft) URL.revokeObjectURL(draft.url); }, [draft]);

  async function submit() {
    if (job.current) return;
    const controller = new AbortController();
    job.current = controller;
    setBusy(true);
    setMessage("");
    const headers = { Authorization: `Bearer ${code.trim()}`, "Content-Type": "application/json" };
    try {
      if (!connected) {
        const response = await fetch(bridge + "status", { headers, signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error("터미널에 표시된 연결 코드를 확인해 주세요.");
        if ((await response.json()).status !== "connected") throw new Error("Codex CLI 설치와 codex login 상태를 확인해 주세요.");
        setConnected(true);
        return;
      }
      const response = await fetch(bridge + "props", { method: "POST", headers, signal: controller.signal,
        body: JSON.stringify({ prompt, previous: draft?.recipe, referenceJpeg: photo.split(",")[1] }) });
      if (response.status === 403) { setConnected(false); throw new Error("연결 코드가 바뀌었어요. 다시 연결해 주세요."); }
      const result = await response.json();
      if (!response.ok) throw new Error(failure[result.reason] ?? "모델 생성에 실패했어요. 다시 시도해 주세요.");
      const recipe = parsePropRecipe(JSON.stringify(result.recipe));
      if (!recipe?.nodes.length) throw new Error(failure["invalid-result"]);
      const object = buildPropObject(recipe);
      let blob: Blob;
      try { blob = await encodeModel(object); } finally { disposeGeneratedModel(object); }
      if (controller.signal.aborted) return;
      const name = recipe.title.replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, 72);
      const file = new File([blob], `소품-${name || "초안"}.glb`, { type: GLB_TYPE });
      setDraft({ recipe, file, url: URL.createObjectURL(file), snapshot: { label: recipe.title, file: file.name,
        revision: crypto.randomUUID(), bytes: file.size, publishedAt: new Date().toISOString() } });
      setHistory((previous) => [...previous, prompt]);
      setPrompt("");
      setMessage("초안을 준비했어요.");
    } catch (error) {
      if (!controller.signal.aborted) setMessage(error instanceof TypeError
        ? "로컬 연결을 확인해 주세요. 브라우저에서 로컬 네트워크 접근을 허용해야 해요."
        : error instanceof Error ? error.message : "연결하지 못했어요.");
    } finally { job.current = null; setBusy(false); }
  }

  return <div className="kordi-ops-studio">
    <section className="kordi-ops-block kordi-ops-upload" aria-label="Codex 작업 공간" data-connected={connected}>
      <h2>{connected ? "내 Codex 연결됨" : "내 Codex 연결"}</h2>
      <form className="grid gap-2" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        {!connected ? <>
          <p className="kordi-ops-muted">이 컴퓨터에서 Codex에 로그인한 뒤 Kordi의 client 폴더에서 실행하세요.</p>
          <code>pnpm studio:connect</code>
          <label htmlFor="pairing-code">터미널 연결 코드</label>
          <Input id="pairing-code" type="password" autoComplete="off" value={code} disabled={busy} onChange={(e) => setCode(e.target.value)} />
        </> : <>
          {history.length > 0 && <ol aria-label="모델 수정 기록" className="kordi-ops-requests">
            {history.map((item, i) => <li key={i}>{item}</li>)}
          </ol>}
          <label htmlFor="model-prompt">{draft ? "수정할 부분" : "만들고 싶은 소품"}</label>
          <Textarea id="model-prompt" rows={4} maxLength={AI_PROMPT_LIMIT} value={prompt} disabled={busy}
            placeholder={draft ? "갓 높이만 20% 낮춰줘" : "피아노 위에 놓을 황동 램프를 만들어줘"} onChange={(e) => setPrompt(e.target.value)} />
          <label htmlFor="model-reference">참고 사진 (선택)</label>
          <Input id="model-reference" type="file" accept="image/png,image/jpeg,image/webp" disabled={busy}
            onChange={async (event) => {
              const version = ++photoVersion.current;
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              setReading(true); setMessage("");
              try {
                const image = await referenceImage(file);
                if (version === photoVersion.current) setPhoto(image);
              } catch (error) {
                if (version === photoVersion.current) setMessage(error instanceof Error ? error.message : "사진을 읽을 수 없어요.");
              } finally { if (version === photoVersion.current) setReading(false); }
            }} />
          {photo && <div><img src={photo} width="128" alt="Codex에 보낼 참고 사진" />
            <Button type="button" size="sm" variant="ghost" disabled={busy || reading} onClick={() => setPhoto("")}>사진 제거</Button></div>}
          <p className="kordi-ops-muted">요청과 첨부한 사진은 생성할 때 내 Codex로 전송돼요.</p>
        </>}
        <Button type="submit" disabled={busy || reading || (connected ? prompt.trim().length < 3 : !code.trim())}>
          {busy ? (connected ? "모델 생성 중…" : "연결 중…") : !connected ? "내 Codex 연결" : draft ? "초안 수정" : "3D 초안 생성"}
        </Button>
        {busy && <Button type="button" variant="outline" onClick={() => { job.current?.abort(); setMessage("취소했어요."); }}>취소</Button>}
      </form>
      {message && <p role="status">{message}</p>}
      {draft && <div className="flex flex-wrap gap-2">
        <Button disabled={busy || sharing} onClick={() => void onShare(draft.file)}>초안 팀에 공유</Button>
        <Button variant="outline" disabled={busy || sharing || reading} onClick={() => {
          setDraft(undefined); setHistory([]); setPhoto(""); setPrompt(""); setMessage("");
        }}>새 소품</Button>
      </div>}
    </section>
    <div className="kordi-ops-preview">{draft
      ? <StudioModelPreview editorCanvas={canvas} key={draft.snapshot.revision} snapshot={draft.snapshot} modelUrl={draft.url} locale="ko" />
      : <p className="kordi-ops-block">생성한 소품을 여기에서 돌려볼 수 있어요.</p>}</div>
  </div>;
}
