"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/shared/ui/button";
import { buttonVariants } from "@/shared/ui/button-variants";
import { Input } from "@/shared/ui/input";
import { AdminHeader } from "./admin-header";
import { GLB_TYPE, isStudioFilename, MAX_PREVIEW_BYTES, STUDIO_PREVIEW_PATH, studioState, type StudioModel, type StudioState } from "./studio-api";
import "./admin.css";

const ModelPreview = dynamic(
  () => import("@/widgets/piano-world/studio-preview").then((module) => module.StudioModelPreview),
  { ssr: false, loading: () => <p role="status">3D 뷰어를 불러오는 중이에요.</p> },
);

export function StudioUnavailable() {
  return <main className="kordi-ops kordi-ops-main">
    <h1>3D 검사소</h1>
    <p role="status">검사소에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.</p>
    <Button type="button" variant="outline" onClick={() => window.location.reload()}>다시 시도</Button>
  </main>;
}

export function AdminStudio({ initial }: { initial: StudioState }) {
  const [snapshot, setSnapshot] = useState<StudioModel | null>(initial.snapshot);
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
    if (posting.current) return;
    const form = event.currentTarget;
    const file = new FormData(form).get("model");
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
      form.reset();
    } catch {
      setError("모델을 올리지 못했어요. 다시 시도해 주세요.");
      setUpload("idle");
    } finally {
      posting.current = false;
    }
  }

  return <div className="kordi-ops">
    <AdminHeader>
      <div className="kordi-ops-operator">
        {initial.root && <Link href="/" prefetch={false} className={buttonVariants({ size: "sm", variant: "outline" })}>플레이어 대시보드</Link>}
        <form action="/api/auth/logout" method="post">
          <Button type="submit" size="sm" variant="outline">로그아웃</Button>
        </form>
      </div>
    </AdminHeader>
    <main className="kordi-ops-main">
      <div className="kordi-ops-heading">
        <div>
          <h1>3D 검사소</h1>
          <p className="kordi-ops-muted">팀에 공유한 모델을 돌려보고 GLB로 저장할 수 있어요.</p>
        </div>
        <span className="kordi-ops-tag">{initial.root ? "루트 관리자" : "검사소 전용"}</span>
      </div>
      <section className="kordi-ops-block p-4 sm:p-5" aria-labelledby="studio-upload-title">
        <h2 id="studio-upload-title" className="mb-3 text-base font-semibold">모델 공유</h2>
        <form className="grid gap-3" onSubmit={(event) => void publish(event)} aria-busy={upload === "pending"}>
          <label htmlFor="studio-glb" className="text-sm font-medium">GLB 파일</label>
          <Input id="studio-glb" type="file" name="model" accept=".glb,model/gltf-binary" required
            aria-invalid={!!error} aria-describedby={error ? "studio-file-help studio-upload-error" : "studio-file-help"}
            onChange={() => { setError(""); if (!posting.current) setUpload("idle"); }} />
          <p id="studio-file-help" className="kordi-ops-muted">
            4MB 이하 GLB를 선택하세요. 공유하면 팀 화면의 모델만 바뀌고 게임 에셋은 그대로예요.
          </p>
          {error && <p id="studio-upload-error" role="alert" className="text-destructive">{error}</p>}
          <div><Button type="submit" disabled={upload === "pending"}>{upload === "pending" ? "공유하는 중…" : "검사소에 공유"}</Button></div>
          {upload !== "idle" && <p role="status">{upload === "done" ? "모델을 공유했어요." : "GLB를 업로드하고 있어요."}</p>}
        </form>
      </section>
      {connectionLost && <p role="status" className="px-1 py-3">검사소에 다시 연결하는 중이에요.</p>}
      <div className="mt-4">
        {snapshot ? <ModelPreview key={snapshot.revision}
          snapshot={{ ...snapshot, label: snapshot.file.replace(/\.glb$/i, "") }} locale="ko"
          modelUrl={`${STUDIO_PREVIEW_PATH}/${snapshot.revision}`} />
          : <p className="kordi-ops-block p-4" role="status">아직 공유한 모델이 없어요.</p>}
      </div>
    </main>
  </div>;
}
