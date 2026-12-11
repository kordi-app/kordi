"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { ChoiceField } from "@/shared/ui/choice-field";
import { Input } from "@/shared/ui/input";
import { Textarea } from "@/shared/ui/textarea";
import { AI_PROMPT_LIMIT, buildPropObject, disposeGeneratedModel, encodeModel, parsePropRecipe,
  isAiProvider, StudioModelPreview, type AiProvider, type ProviderInfo, type PropRecipe, type StudioSnapshot } from "@/widgets/piano-world/studio-preview";
import { GLB_TYPE, MAX_PREVIEW_BYTES } from "./studio-api";

const bridge = "http://127.0.0.1:6010/__studio/ai/";
const failure: Record<string, string> = {
  busy: "다른 모델을 생성하고 있어요. 잠시 후 다시 시도해 주세요.",
  "timed-out": "생성 시간이 초과됐어요. 요청을 줄여 다시 시도해 주세요.",
  "invalid-result": "초안을 읽을 수 없어요. 소품의 모양을 좀 더 구체적으로 설명해 주세요.",
  "unknown-model": "사용할 수 없는 모델이에요. 다시 연결해 모델 목록을 갱신해 주세요.",
  "meshy-catalog": "Meshy 모델 목록을 가져오지 못했어요. 잠시 후 다시 연결해 주세요.",
  "meshy-key": "Meshy API 키를 확인한 뒤 연결 서버를 다시 실행해 주세요.",
  "meshy-quota": "Meshy의 남은 크레딧과 API 사용 한도를 확인해 주세요.",
  "meshy-failed": "Meshy 생성에 실패했어요. Meshy 작업 내역에서 상태를 확인해 주세요.",
  "model-too-large": "생성된 GLB가 미리보기 한도인 24MB를 넘었어요.",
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

const names = { codex: "Codex", claude: "Claude Code", meshy: "Meshy" };
const setup = {
  codex: "Codex CLI를 설치하고 codex login을 실행한 뒤 연결 상태를 다시 확인해 주세요.",
  claude: "Claude Code를 설치하고 claude auth login을 실행한 뒤 연결 상태를 다시 확인해 주세요.",
  meshy: "MESHY_API_KEY 환경 변수를 설정하고 pnpm studio:connect를 다시 실행한 뒤 새 코드로 연결해 주세요.",
};

type Concept = { taskId: string; image: string; label: string };
type Draft = { sourceImage?: string; recipe?: PropRecipe; file: File; url: string; snapshot: StudioSnapshot };

export default function StudioGenerator({ onShare, sharing, canvas, children }: {
  canvas: { background: string; grid: boolean };
  children: ReactNode;
  onShare: (file: File) => Promise<void>; sharing: boolean;
}) {
  const [code, setCode] = useState("");
  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  const [provider, setProvider] = useState<AiProvider>("codex");
  const [model, setModel] = useState("");
  const selected = providers.find((item) => item.id === provider);
  const connected = providers.length > 0;
  const [prompt, setPrompt] = useState("");
  const [photo, setPhoto] = useState("");
  const [concepts, setConcepts] = useState<Concept[]>([]);
  const [conceptId, setConceptId] = useState("");
  const [draft, setDraft] = useState<Draft>();
  const [history, setHistory] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const job = useRef<AbortController | null>(null);
  const photoVersion = useRef(0);
  const [reading, setReading] = useState(false);
  useEffect(() => () => { job.current?.abort(); photoVersion.current++; }, []);
  useEffect(() => () => { if (draft) URL.revokeObjectURL(draft.url); }, [draft]);

  const revising = Boolean(draft?.recipe && provider !== "meshy");

  const imageWorkflow = provider === "meshy" && selected?.imageTo3D === true;
  const needsConcepts = imageWorkflow && !photo && concepts.length === 0;
  const chosen = concepts.find(concept => concept.taskId === conceptId);
  const actionLabel = !connected ? "AI 도구 연결" : needsConcepts ? "시안 2개 생성"
    : imageWorkflow ? (photo ? "사진으로 3D 생성" : "선택한 시안으로 3D 생성")
    : revising ? "초안 수정" : "3D 초안 생성";
  const hasInput = (imageWorkflow && Boolean(photo)) || prompt.trim().length >= 3;
  const needsChoice = imageWorkflow && concepts.length > 0 && !chosen;
  const canSubmit = connected ? selected?.status === "connected" && hasInput && !needsChoice : Boolean(code.trim());

  function clearConcepts() {
    setConcepts([]);
    setConceptId("");
  }

  async function submit() {
    if (job.current || !canSubmit) return;
    const controller = new AbortController();
    job.current = controller;
    setBusy(true);
    setMessage("");
    const headers = { Authorization: `Bearer ${code.trim()}`, "Content-Type": "application/json" };
    try {
      if (!connected) {
        const response = await fetch(bridge + "status?providers=1", { headers, signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error("터미널에 표시된 연결 코드를 확인해 주세요.");
        const status = await response.json();
        const options: ProviderInfo[] = Array.isArray(status.providers) ? status.providers.filter(
          (item: ProviderInfo) => item && isAiProvider(item.id) && Array.isArray(item.models),
        ) : [{ id: "codex", status: status.status, models: [] }];
        if (!options.length) throw new Error("연결 서버를 업데이트한 뒤 다시 연결해 주세요.");
        setProviders(options);
        setProvider(options.find((item) => item.status === "connected")?.id ?? options[0].id);
        setModel("");
        return;
      }
      const shapeInput = imageWorkflow && photo ? "photo" : imageWorkflow && chosen ? { taskId: chosen.taskId } : undefined;
      const description = prompt.trim() || "사진 소품";
      const response = await fetch(bridge + (needsConcepts ? "concepts" : "props"), { method: "POST", headers, signal: controller.signal,
        body: JSON.stringify({ prompt: description, provider, shapeInput, lathe: true, model: model || undefined, previous: revising ? draft?.recipe : undefined, referenceJpeg: photo.split(",")[1] }) });
      if (response.status === 403) { clearConcepts(); setProviders([]); throw new Error("연결 코드가 바뀌었어요. 다시 연결해 주세요."); }
      if (!response.ok) {
        const { reason } = await response.json();
        throw new Error(reason === "signed-out" ? setup[provider] : failure[reason] ?? "모델 생성에 실패했어요. 다시 시도해 주세요.");
      }
      if (needsConcepts) {
        const { concepts: options } = await response.json();
        if (!Array.isArray(options) || !options.length || options.length > 2 || !options.every(option =>
          typeof option?.taskId === "string" && typeof option.label === "string" && typeof option.image === "string" && option.image.startsWith("https://assets.meshy.ai/"))) {
          throw new Error(failure["invalid-result"]);
        }
        if (controller.signal.aborted) return;
        setConcepts(options);
        setConceptId("");
        setMessage(options.length === 1 ? "시안 한 장이 완성됐어요. 선택하면 3D로 만들 수 있어요." : "3D로 만들 시안을 선택하세요.");
        return;
      }
      let recipe: PropRecipe | undefined;
      let blob: Blob;
      let title = description.slice(0, 72);
      if (provider === "meshy") {
        if (response.headers.get("content-type")?.split(";")[0] !== GLB_TYPE) throw new Error(failure["invalid-result"]);
        blob = await response.blob();
      } else {
        const result = await response.json();
        recipe = parsePropRecipe(JSON.stringify(result.recipe)) ?? undefined;
        if (!recipe?.nodes.length) throw new Error(failure["invalid-result"]);
        title = recipe.title;
        const object = buildPropObject(recipe);
        try { blob = await encodeModel(object); } finally { disposeGeneratedModel(object); }
      }
      if (controller.signal.aborted) return;
      const name = title.replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, 72);
      const file = new File([blob], `소품-${name || "초안"}.glb`, { type: GLB_TYPE });
      setDraft({ sourceImage: imageWorkflow ? photo || chosen?.image : undefined, recipe, file, url: URL.createObjectURL(file), snapshot: { label: title, file: file.name,
        revision: crypto.randomUUID(), bytes: file.size, publishedAt: new Date().toISOString() } });
      setHistory((previous) => revising ? [...previous, description] : [description]);
      clearConcepts();
      if (imageWorkflow) setPhoto("");
      setPrompt("");
      setMessage("초안을 준비했어요.");
    } catch (error) {
      if (!controller.signal.aborted) setMessage(error instanceof TypeError
        ? "로컬 연결을 확인해 주세요. 브라우저에서 로컬 네트워크 접근을 허용해야 해요."
        : error instanceof Error ? error.message : "연결하지 못했어요.");
    } finally { job.current = null; setBusy(false); }
  }

  return <div className="kordi-ops-studio">
    <section className="kordi-ops-block kordi-ops-upload" aria-label="AI 소품 생성" data-connected={connected}>
      <h2>{connected ? "AI 도구 연결됨" : "AI 도구 연결"}</h2>
      <form className="grid gap-2" aria-busy={busy} onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        {!connected ? <>
          <p className="kordi-ops-muted">이 컴퓨터의 Kordi client 폴더에서 연결 서버를 실행하세요.</p>
          <code>pnpm studio:connect</code>
          <label htmlFor="pairing-code">터미널 연결 코드</label>
          <Input id="pairing-code" type="password" autoComplete="off" value={code} disabled={busy} onChange={(e) => setCode(e.target.value)} />
        </> : <>
          <ChoiceField<AiProvider> label="생성 도구" value={provider} disabled={busy || reading}
            options={providers.map((item) => ({ value: item.id, label: names[item.id] + (item.status !== "connected" ? " (설정 필요)" : "") }))}
            onChange={(value) => { setProvider(value); setModel(""); clearConcepts(); setMessage(""); }} />
          <ChoiceField label="모델" value={model} disabled={busy || selected?.status !== "connected"}
            options={[{ value: "", label: provider === "meshy" ? "Meshy 기본 모델" : "CLI 기본 모델" },
              ...(selected?.models ?? []).map((id) => ({ value: id, label: id }))]}
            onChange={setModel} />
          {selected?.status !== "connected" && <p role="status">{setup[provider]}</p>}
          <Button type="button" variant="ghost" disabled={busy || reading} onClick={() => { clearConcepts(); setProviders([]); setMessage(""); }}>다시 연결</Button>
          {history.length > 0 && <ol aria-label="모델 수정 기록" className="kordi-ops-requests">
            {history.map((item, i) => <li key={i}>{item}</li>)}
          </ol>}
          <label htmlFor="model-prompt">{imageWorkflow && photo ? "소품 이름 (선택)" : revising ? "수정할 부분" : "만들고 싶은 소품"}</label>
          <Textarea id="model-prompt" rows={4} maxLength={AI_PROMPT_LIMIT} value={prompt} disabled={busy}
            placeholder={revising ? "갓 높이만 20% 낮춰줘" : "피아노 위에 놓을 황동 램프를 만들어줘"} onChange={(e) => { setPrompt(e.target.value); clearConcepts(); setMessage(""); }} />
          <label htmlFor="model-reference">{imageWorkflow ? "형상 기준 사진 (선택)" : "참고 사진 (선택)"}</label>
          <Input id="model-reference" type="file" accept="image/png,image/jpeg,image/webp" disabled={busy}
            onChange={async (event) => {
              const version = ++photoVersion.current;
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              setReading(true); setMessage("");
              try {
                const image = await referenceImage(file);
                if (version === photoVersion.current) { setPhoto(image); clearConcepts(); }
              } catch (error) {
                if (version === photoVersion.current) setMessage(error instanceof Error ? error.message : "사진을 읽을 수 없어요.");
              } finally { if (version === photoVersion.current) setReading(false); }
            }} />
          {photo && <div><Image unoptimized src={photo} width={128} height={128} className="h-auto" alt={`${names[provider]}에 보낼 참고 사진`} />
            <Button type="button" size="sm" variant="ghost" disabled={busy || reading} onClick={() => setPhoto("")}>사진 제거</Button></div>}
          {imageWorkflow && concepts.length > 0 && <fieldset disabled={busy} className="grid grid-cols-2 gap-2">
            <legend>3D로 만들 시안</legend>
            {concepts.map((concept, i) => <label key={concept.taskId} className="cursor-pointer rounded border p-1 has-[:checked]:border-foreground focus-within:outline-2 focus-within:outline-ring">
              <Image unoptimized src={concept.image} width={160} height={160} alt="" className="aspect-square w-full object-contain" />
              <input type="radio" name="concept" checked={concept.taskId === conceptId}
                onChange={() => setConceptId(concept.taskId)} /> 시안 {i + 1} · {concept.label}
            </label>)}
          </fieldset>}
          <p className="kordi-ops-muted">{imageWorkflow
            ? "설명으로 시안 두 장을 만들거나, 사진 한 장으로 바로 3D 모델을 만들 수 있어요. 시안 생성과 3D 생성에 각각 Meshy 크레딧이 사용돼요."
            : provider === "meshy" ? "설명으로 새 3D 모델을 만들고 사진은 텍스처 참고용으로 사용해요. 생성 시 Meshy 크레딧이 사용되며, 대기를 중단해도 제출한 작업은 계속될 수 있어요." : `생성할 때 요청과 참고 사진을 ${names[provider]}로 보내요.`}</p>
        </>}
        <Button type="submit" disabled={busy || reading || !canSubmit}>
          {busy ? (!connected ? "연결 중…" : needsConcepts ? "시안 생성 중…" : "모델 생성 중…") : actionLabel}
        </Button>
        {busy && <Button type="button" variant="outline" onClick={() => { job.current?.abort(); setMessage(connected && provider === "meshy" ? "결과 대기를 중단했어요. Meshy에서 작업 상태를 확인할 수 있어요." : "취소했어요."); }}>{connected && provider === "meshy" ? "대기 중단" : "취소"}</Button>}
      </form>
      {message && <p role="status">{message}</p>}
      {draft?.sourceImage && <figure>
        <Image unoptimized width={160} height={160} className="h-auto" src={draft.sourceImage} alt="3D 생성에 사용한 원본 이미지" />
        <figcaption>형상 비교 원본</figcaption>
      </figure>}
      {draft && <div className="flex flex-wrap gap-2">
        <Button disabled={busy || sharing || draft.file.size > MAX_PREVIEW_BYTES} onClick={() => void onShare(draft.file)}>초안 팀에 공유</Button>
        {draft.file.size > MAX_PREVIEW_BYTES && <p>팀 공유는 4MB까지 가능해요. GLB 저장으로 내려받을 수 있어요.</p>}
        <Button variant="outline" disabled={busy || sharing || reading} onClick={() => {
          setDraft(undefined); clearConcepts(); setHistory([]); setPhoto(""); setPrompt(""); setMessage("");
        }}>새 소품</Button>
      </div>}
      {children}
    </section>
    <div className="kordi-ops-preview">{draft
      ? <StudioModelPreview editorCanvas={canvas} key={draft.snapshot.revision} snapshot={draft.snapshot} modelUrl={draft.url} locale="ko" />
      : <p className="kordi-ops-block">생성한 소품을 여기에서 돌려볼 수 있어요.</p>}</div>
  </div>;
}
