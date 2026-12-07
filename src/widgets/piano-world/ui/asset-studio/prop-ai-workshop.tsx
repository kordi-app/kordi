"use client";

import { ArrowRight, Box, Crosshair, LoaderCircle, Pencil } from "lucide-react";
import { useEffect, useId, useRef, useState, type Dispatch, type FormEvent, type SetStateAction } from "react";
import { useLocale } from "next-intl";
import { Button } from "@/shared/ui/button";
import { MonoCard } from "@/shared/ui/mono-card";
import { SectionHeader } from "@/shared/ui/section-header";
import { Textarea } from "@/shared/ui/textarea";
import { STUDIO_COPY } from "./copy";
import type { AiConnection, PropAiClient } from "./prop-ai-client";
import { PROP_AI_COPY } from "./prop-ai-copy";
import { AI_PROMPT_LIMIT } from "./prop-ai-plan";
import { PROP_COPY } from "./prop-copy";
import type { PropRecipe } from "./prop-recipe";
import { PropViewport } from "./prop-viewport";

export type AiWorkspace = { prompt: string; draft?: PropRecipe; fresh?: boolean };
const noSelection: number[] = [];
const noop = () => {};
const mobile = "pointer-coarse:min-h-11";

export function PropAiWorkshop({ client, workspace, setWorkspace, onEdit }: {
  client?: PropAiClient;
  workspace: AiWorkspace;
  setWorkspace: Dispatch<SetStateAction<AiWorkspace>>;
  onEdit: (recipe: PropRecipe) => void;
}) {
  const locale = useLocale() === "ko" ? "ko" : "en";
  const copy = PROP_AI_COPY[locale];
  const { draft, prompt, fresh } = workspace;
  const revising = !!draft && !fresh;
  const [connection, setConnection] = useState<AiConnection | "checking">("checking");
  const [probe, setProbe] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();
  const [fitRequest, setFitRequest] = useState(1);
  const job = useRef<AbortController | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const formId = useId();
  const previewId = useId();
  const current = client ? connection : "offline";
  const canSubmit = current === "connected" && !busy && prompt.trim().length >= 3;

  useEffect(() => {
    if (!client) return;
    const controller = new AbortController();
    client.status(controller.signal).then(
      (status) => { if (!controller.signal.aborted) setConnection(status); },
      () => { if (!controller.signal.aborted) setConnection("offline"); },
    );
    return () => controller.abort();
  }, [client, probe]);

  useEffect(() => () => job.current?.abort(), []);

  function cancel() {
    job.current?.abort();
    job.current = null;
    setBusy(false);
    setMessage({ text: copy.canceled });
    field.current?.focus();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client || !canSubmit || job.current) return;
    const controller = new AbortController();
    job.current = controller;
    setBusy(true);
    setMessage(undefined);
    try {
      const result = await client.generate({ prompt: prompt.trim(), ...(revising ? { previous: draft } : {}) }, controller.signal);
      if (controller.signal.aborted) return;
      if (!result.ok) {
        if (result.reason === "signed-out") setConnection("signed-out");
        setMessage({ text: copy.failure[result.reason], error: true });
        return;
      }
      setWorkspace({ draft: result.recipe, prompt: "" });
      setFitRequest((count) => count + 1);
      setMessage({ text: copy.ready });
    } catch {
      if (!controller.signal.aborted) setMessage({ text: copy.failure.failed, error: true });
    } finally {
      if (job.current === controller) {
        job.current = null;
        setBusy(false);
      }
    }
  }

  return <div className="grid items-start gap-4 lg:grid-cols-[minmax(15rem,0.85fr)_minmax(0,1.45fr)] xl:grid-cols-[minmax(18rem,23rem)_minmax(0,1fr)]">
    <MonoCard className="min-w-0">
      <form className="space-y-5 p-4 sm:p-5" onSubmit={(event) => void submit(event)}>
        <div>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[0.6875rem] font-semibold tracking-[.13em] text-muted-foreground">CODEX / 3D</span>
            <span role="status" className="inline-flex max-w-full items-center gap-1.5 text-xs font-medium text-foreground">
              <span aria-hidden="true" className={`size-1.5 shrink-0 rounded-full ${current === "connected" ? "bg-emerald-600 dark:bg-emerald-400" : "bg-muted-foreground"}`} />
              {copy.connection[current]}
            </span>
          </div>
          <SectionHeader size="md">{copy.heading}</SectionHeader>
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{copy.description}</p>
        </div>

        <div className="space-y-2">
          <div className="flex min-h-7 flex-wrap items-center justify-between gap-x-2">
            <label htmlFor={formId} className="text-sm font-medium">{revising ? copy.revisionPrompt : copy.prompt}</label>
            {draft && <Button variant="link" size="xs" type="button" className={mobile} disabled={busy} onClick={() => {
              setWorkspace((previous) => ({ ...previous, fresh: !previous.fresh, prompt: "" }));
              setMessage(undefined);
              field.current?.focus();
            }}>{revising ? copy.startNew : copy.continueDraft}</Button>}
          </div>
          <Textarea id={formId} ref={field} value={prompt} readOnly={busy} rows={5} maxLength={AI_PROMPT_LIMIT}
            aria-describedby={`${formId}-usage`} placeholder={revising ? copy.revisePlaceholder : copy.placeholder}
            onChange={(event) => {
              const value = event.currentTarget.value;
              setWorkspace((previous) => ({ ...previous, prompt: value }));
            }} />
          <div className="flex justify-end">
            <span aria-hidden="true" className="font-mono text-xs tabular-nums text-muted-foreground">{prompt.length} / {AI_PROMPT_LIMIT}</span>
          </div>
          {!revising && <div>
            <p className="mb-2 text-xs text-muted-foreground">{copy.examples}</p>
            <div className="flex flex-wrap gap-1.5">
              {copy.samples.map((item) => <Button key={item.label} type="button" size="xs" variant="outline" className={mobile} disabled={busy}
                onClick={() => {
                  setWorkspace((previous) => ({ ...previous, prompt: item.prompt }));
                  field.current?.focus();
                }}>{item.label}</Button>)}
            </div>
          </div>}
        </div>

        {current !== "checking" && current !== "connected" && (
          <div className="space-y-2 rounded-control border border-border bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground">
            <p>{current === "offline" ? copy.offlineHint : current === "signed-out" ? copy.signInHint : copy.installHint}</p>
            {current === "offline" && <code className="block select-all font-mono text-foreground" aria-label={copy.launch}>pnpm studio</code>}
            {client && <Button type="button" className={mobile} size="xs" variant="outline" onClick={() => {
              setConnection("checking");
              setProbe((count) => count + 1);
            }}>{copy.recheck}</Button>}
          </div>
        )}

        <div className="space-y-2">
          {busy ? <Button key="cancel" type="button" variant="outline" size="lg" className="w-full" onClick={(event) => {
            event.preventDefault();
            cancel();
          }}>{copy.cancel}</Button>
            : <Button key="submit" type="submit" size="lg" className="w-full" disabled={!canSubmit}>
              {revising ? copy.revise : copy.generate}<ArrowRight aria-hidden="true" />
            </Button>}
          <p id={`${formId}-usage`} className="text-xs text-muted-foreground">{copy.submitNote}</p>
          <p role="status" className={busy || message ? `text-xs ${message?.error ? "text-destructive" : "text-foreground"}` : "sr-only"}>
            {busy ? <><LoaderCircle className="mr-1.5 inline size-3.5 motion-safe:animate-spin" aria-hidden="true" />{copy.generating}</> : message?.text}
          </p>
        </div>
      </form>
    </MonoCard>

    <MonoCard role="region" aria-labelledby={previewId} className="min-w-0 overflow-hidden">
      <div className="flex min-h-[3.75rem] flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-5">
        <div className="min-w-0">
          <SectionHeader id={previewId} size="sm" className={draft ? "text-muted-foreground" : undefined}>{copy.preview}</SectionHeader>
          {draft && <p className="break-words text-sm font-medium">{draft.title}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-control border border-border bg-muted/30 px-2 py-1 text-xs text-muted-foreground">
            {draft ? copy.parts(draft.nodes.length) : copy.pending}
          </span>
          {draft && <Button type="button" variant="outline" size="xs" className={mobile} onClick={() => setFitRequest((count) => count + 1)}>
            <Crosshair aria-hidden="true" />{PROP_COPY[locale].fit}
          </Button>}
        </div>
      </div>
      <div className="border-y border-border bg-[#303944]">
        {draft ? <PropViewport nodes={draft.nodes} selection={noSelection} mode="translate" fitRequest={fitRequest}
          snap={false} onPick={noop} onTransform={noop} label={`${copy.preview} · ${draft.title}`} unavailable={STUDIO_COPY[locale].unavailable} /> :
          <div className="grid h-[clamp(18rem,53dvh,40rem)] place-items-center bg-[#f4f1ea] px-5 text-center dark:bg-[#252930]">
            <div className="max-w-[21rem]">
              <div aria-hidden="true" className="relative mx-auto mb-5 grid size-24 place-items-center rounded-[1.75rem] border border-black/10 bg-white/60 text-[#51625e] dark:border-white/10 dark:bg-white/5 dark:text-[#b4d0c7]">
                <Box className="size-12" strokeWidth={1.05} />
                <span className="absolute -right-1.5 -top-1.5 size-4 rounded-full border-4 border-[#f4f1ea] bg-[#68867c] dark:border-[#252930] dark:bg-[#9ab7ad]" />
              </div>
              <p className="text-base font-semibold text-foreground">{copy.previewEmpty}</p>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{copy.previewHint}</p>
            </div>
          </div>}
      </div>
      <div className="flex min-h-[3.75rem] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-5">
        <p className="text-xs leading-relaxed text-muted-foreground">{draft ? copy.orbit : copy.editHint}</p>
        {draft && <Button type="button" size="sm" className={mobile} disabled={busy} onClick={() => onEdit(draft)}>
          <Pencil aria-hidden="true" />{copy.edit}</Button>}
      </div>
    </MonoCard>
  </div>;
}
