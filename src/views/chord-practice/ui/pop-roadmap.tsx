import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowRight, Check, Music2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { nextPopChart, nextPopStep, passedPopStep, popRoadmapLesson, popSteps, type PopResult, type PopStep, type PopRoadmapStore } from "@kordi/practice/pop-roadmap";
import type { AccompanimentLesson } from "@kordi/practice/accompaniment";
import type { usePianoInput } from "@/features/piano-player";
import { Button } from "@/shared/ui/button";
import { cn } from "@/shared/lib/utils";
import { PopRoadmapPlayer } from "./pop-roadmap-player";

type Take = { step: PopStep; lesson: AccompanimentLesson | null };
type Result = { step: PopStep; results: readonly PopResult[] };

export function PopRoadmap({ store, piano, resume = false, quickAction, libraryAction, reviewAction }: {
  store: PopRoadmapStore; resume?: boolean; piano: ReturnType<typeof usePianoInput>;
  quickAction: ReactNode; libraryAction: ReactNode; reviewAction?: ReactNode;
}) {
  const t = useTranslations("popRoadmap");
  const [showPrep, setShowPrep] = useState(resume);
  const [done, setDone] = useState<PopStep[] | null>(null);
  const [readError, setReadError] = useState(false);
  const [reload, setReload] = useState(0);
  const [take, setTake] = useState<Take | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [save, setSave] = useState<"idle" | "pending" | "error">("idle");
  const previousChart = useRef<number | undefined>(undefined);
  const heading = useRef<HTMLHeadingElement>(null);
  const opened = useRef(false);
  useEffect(() => {
    let mounted = true;
    store.read().then(rows => { if (mounted) setDone(rows); })
      .catch(() => { if (mounted) setReadError(true); });
    return () => { mounted = false; };
  }, [store, reload]);
  useEffect(() => { if (opened.current && !take) heading.current?.focus(); }, [take, result, showPrep]);

  const current = nextPopStep(done ?? []);
  function start(step: PopStep) {
    opened.current = true;
    setShowPrep(false);
    void piano.startAudio();
    if (step === "popchart" || step === "popfg") previousChart.current = nextPopChart(previousChart.current);
    setResult(null);
    setSave("idle");
    setTake({ step, lesson: step === "popshape" ? null : popRoadmapLesson(step, previousChart.current ?? 0) });
  }
  async function record(attempt: Result) {
    setSave("pending");
    try {
      await store.complete(attempt.step, attempt.results);
      setDone(rows => popSteps.filter(step => step === attempt.step || rows?.includes(step)));
      setSave("idle");
    } catch { setSave("error"); }
  }
  function finish(results: readonly PopResult[]) {
    if (!take) return;
    const attempt = { step: take.step, results };
    setTake(null);
    setResult(attempt);
    if (passedPopStep(attempt.step, results) && !done?.includes(attempt.step)) void record(attempt);
  }

  if (take) return <PopRoadmapPlayer step={take.step} lesson={take.lesson} piano={piano}
    onFinish={finish} onExit={() => setTake(null)} />;

  if (showPrep && done && current) return <section className="mx-auto w-full max-w-xl space-y-4 px-5 py-8">
    <p className="text-sm text-muted-foreground">{t("title")} · {t("count", { count: done.length, total: popSteps.length })}</p>
    <h1 className="text-headline-md">{t(current + ".title")}</h1>
    <p>{t(current + ".instruction")}</p>
    <div className="flex flex-wrap gap-2">
      <Button onClick={() => start(current)}>{t(done.length ? "continue" : "start")}</Button>
      <Button variant="outline" onClick={() => { opened.current = true; setShowPrep(false); }}>{t("back")}</Button>
    </div>
  </section>;

  if (result) {
    const passed = passedPopStep(result.step, result.results);
    const onTime = result.results.filter(r => r === "onTime").length;
    const matched = result.results.filter(r => r !== "tryAgain").length;
    return <section className="mx-auto w-full max-w-xl space-y-5 px-5 py-10">
      <p className="text-sm text-muted-foreground">{t(result.step + ".title")}</p>
      <h1 tabIndex={-1} ref={heading} className="text-headline-md outline-none">{t(passed ? "passed" : "tryAgain")}</h1>
      <p>{result.step === "popshape" ? t("shapeResult") : t("chartResult", { matched, onTime })}</p>
      {!passed && <p className="text-sm text-muted-foreground">{t("timingGoal")}</p>}
      {save === "pending" ? <p role="status">{t("saving")}</p>
        : save === "error" ? <div className="space-y-3"><p role="alert">{t("saveError")}</p>
            <Button onClick={() => void record(result)}>{t("retrySave")}</Button></div>
        : <div className="flex flex-wrap gap-2">
            {passed && current ? <Button onClick={() => start(current)}>{t("next", { title: t(current + ".title") })}<ArrowRight aria-hidden /></Button>
              : !passed ? <Button onClick={() => start(result.step)}>{t("retryLesson")}</Button> : null}
            <Button variant={passed && !current ? "default" : "outline"} onClick={() => setResult(null)}>{t("back")}</Button>
          </div>}
    </section>;
  }

  return <section className="mx-auto w-full max-w-3xl px-5 py-6 sm:px-8 sm:py-10">
    <header className="mb-7 flex flex-wrap items-center justify-between gap-3">
      <h1 tabIndex={-1} ref={heading} className="text-headline-md outline-none">{t("page")}</h1>{quickAction}
    </header>
    <div className="rounded-2xl border border-border">
      <div className="space-y-3 rounded-t-2xl border-b border-border bg-accent/60 px-5 py-5 sm:px-7">
        <div className="flex items-center gap-3"><Music2 aria-hidden className="size-5" /><h2 className="text-2xl font-semibold tracking-tight">{t("title")}</h2></div>
        <p className="text-sm text-muted-foreground">{t("goal")}</p>
        {done && <div className="flex items-center gap-3">
          <progress max={popSteps.length} value={done.length} aria-label={t("title")} className="h-1.5 w-24 appearance-none overflow-hidden rounded-full bg-border [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-border [&::-webkit-progress-value]:bg-primary" />
          <span className="text-xs tabular-nums">{t("count", { count: done.length, total: popSteps.length })}</span>
        </div>}
      </div>
      {done ? <ol className="px-4 py-2 sm:px-6">
        {popSteps.map((step, index) => {
          const complete = done.includes(step);
          const active = current === step;
          return <li key={step} aria-current={active ? "step" : undefined} className="relative flex gap-3 py-4 sm:gap-4">
            {index < popSteps.length - 1 && <span aria-hidden className="absolute start-[17px] top-12 -bottom-4 border-s border-border" />}
            <span aria-hidden className={cn("z-1 grid size-9 shrink-0 place-items-center rounded-full border border-border bg-background text-sm tabular-nums",
              active && "border-primary bg-primary text-primary-foreground", complete && "text-success")}>
              {complete ? <Check className="size-4" /> : index + 1}
            </span>
            <div className="min-w-0 flex-1 space-y-1 pt-1">
              <h3 className="font-semibold">{t(step + ".title")}<span className="sr-only"> · {t(complete ? "completed" : active ? "current" : "upcoming")}</span></h3>
              <p className="break-keep text-sm text-muted-foreground">{t(step + ".summary")}</p>
              {active && <Button className="mt-2" onClick={() => start(step)}>{t(done.length ? "continue" : "start")}<ArrowRight aria-hidden /></Button>}
              {complete && <Button variant="link" size="sm" className="px-0" aria-label={t("repeatNamed", { title: t(step + ".title") })} onClick={() => start(step)}>{t("repeat")}</Button>}
            </div>
          </li>;
        })}
      </ol> : <div className="p-5">{readError ? <><p role="alert">{t("loadError")}</p><Button variant="outline" onClick={() => { setReadError(false); setReload(n => n + 1); }}>{t("retryLoad")}</Button></> : <p role="status">{t("loading")}</p>}</div>}
      {done && !current && <p role="status" className="border-t border-border px-5 py-4 font-semibold">{t("finished")}</p>}
    </div>
    <div className="mt-4 flex flex-wrap items-center gap-2">{libraryAction}{reviewAction}</div>
  </section>;
}
