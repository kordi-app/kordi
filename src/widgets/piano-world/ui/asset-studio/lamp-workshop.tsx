"use client";

import { useMemo, useRef, useState, type ChangeEvent } from "react";
import { useLocale } from "next-intl";
import { Button } from "@/shared/ui/button";
import { ChoiceField } from "@/shared/ui/choice-field";
import { Input } from "@/shared/ui/input";
import { MonoCard } from "@/shared/ui/mono-card";
import { RangeField } from "@/shared/ui/range-field";
import { SectionHeader } from "@/shared/ui/section-header";
import { AssetStage, type Asset, type StageHandle, type Light } from "./asset-stage";
import { exportLamp } from "./lamp-export";
import {
  LAMP_COLORS, LAMP_LIMITS, LAMP_PRESETS, LAMP_SHADES, LAMP_STYLES, parseLampRecipe, serializeLampRecipe,
  type LampColor, type LampRecipe,
} from "./lamp-recipe";
import { STUDIO_COPY } from "./copy";

const ko = {
  title: "가로등 제작기", preview: "가로등 미리보기", design: "가로등 설계", style: "프리셋",
  hall: "그랜드홀", neon: "네온 거리", height: "높이", arms: "팔 개수", one: "한쪽", two: "양쪽", reach: "팔 길이",
  shade: "갓 형태", lantern: "랜턴", blade: "슬림 바", color: "빛 색",
  amber: "따뜻한 호박색", cyan: "네온 청록", pink: "네온 분홍", white: "차가운 흰색",
  lit: "점등", night: "야간 미리보기", guide: "드래그로 둘러보거나 보기 버튼을 사용하세요.",
  settings: "설정 파일", export: "GLB 내보내기", exporting: "GLB 만드는 중…",
  save: "설정 저장", load: "설정 불러오기", reset: "프리셋 초기화",
  settingsHint: "GLB는 3D 모델 파일이에요. 설정 파일은 나중에 이 제작기에서 다시 열어 수정할 수 있어요.",
  exported: "GLB를 내보냈어요.", saved: "설정 파일을 저장했어요.", loaded: "가로등 설정을 불러왔어요.",
  failed: "GLB를 저장하지 못했어요. 다시 시도해 주세요.",
  invalid: "이 제작기에서 저장한 가로등 설정 JSON을 선택해 주세요. 현재 설정은 바뀌지 않았어요.",
  armCount: (value: number) => `팔 ${value}개`,
};
const en: typeof ko = {
  title: "Streetlamp workshop", preview: "Streetlamp preview", design: "Streetlamp design", style: "Preset",
  hall: "Grand Hall", neon: "Neon District", height: "Height", arms: "Arm count", one: "Single", two: "Double", reach: "Arm reach",
  shade: "Shade", lantern: "Lantern", blade: "Light bar", color: "Light color",
  amber: "Warm amber", cyan: "Neon cyan", pink: "Neon pink", white: "Cool white",
  lit: "Light on", night: "Night preview", guide: "Drag to orbit, or use the view controls.",
  settings: "Files", export: "Export GLB", exporting: "Building GLB…",
  save: "Save recipe", load: "Open recipe", reset: "Reset preset",
  settingsHint: "The GLB is the 3D model. Keep the recipe file to reopen and edit the lamp in this workshop.",
  exported: "GLB exported.", saved: "Recipe saved.", loaded: "Streetlamp recipe opened.",
  failed: "Could not export the GLB. Try again.",
  invalid: "Choose a streetlamp JSON saved in this workshop. Your current design was not changed.",
  armCount: (value: number) => `${value} ${value === 1 ? "arm" : "arms"}`,
};

const INITIAL_VIEW = { yaw: 23, pitch: 9, zoom: 104 };
const COLORS = Object.keys(LAMP_COLORS) as LampColor[];
const wrap = (yaw: number) => ((Math.round(yaw) + 180) % 360 + 360) % 360 - 180;
const noop = () => {};

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function LampWorkshop({ recipe, onRecipe }: { recipe: LampRecipe; onRecipe: (recipe: LampRecipe) => void }) {
  const isKo = useLocale() === "ko";
  const copy = isKo ? ko : en;
  const viewer = isKo ? STUDIO_COPY.ko : STUDIO_COPY.en;
  const [view, setView] = useState(INITIAL_VIEW);
  const [light, setLight] = useState<Light>("studio");
  const [exporting, setExporting] = useState(false);
  const [status, setStatus] = useState<{ message: string; error?: boolean }>();
  const stage = useRef<StageHandle>(null);
  const frame = useRef(0);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const asset = useMemo<Asset>(() => ({ kind: "lamp", recipe }), [recipe]);
  const title = `${copy[recipe.style]} · ${copy[recipe.shade]}`;
  const filename = `kordi-lamp-${recipe.style}`;

  function setValue<Key extends keyof LampRecipe>(key: Key, value: LampRecipe[Key]) {
    onRecipe({ ...recipe, [key]: value });
    setStatus(undefined);
  }

  function preset(style: LampRecipe["style"]) {
    onRecipe({ ...LAMP_PRESETS[style] });
    setStatus(undefined);
  }

  async function saveGlb() {
    setExporting(true);
    setStatus(undefined);
    try {
      saveBlob(await exportLamp(recipe), `${filename}.glb`);
      setStatus({ message: copy.exported });
    } catch {
      setStatus({ message: copy.failed, error: true });
    } finally {
      setExporting(false);
    }
  }

  async function openRecipe(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    try {
      const parsed = file.size <= 16384 ? parseLampRecipe(await file.text()) : null;
      if (parsed) {
        onRecipe(parsed);
        setStatus({ message: copy.loaded });
        return;
      }
    } catch {}
    setStatus({ message: copy.invalid, error: true });
  }

  return <section aria-label={copy.title} className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
    <MonoCard role="region" aria-label={copy.preview} className="min-w-0 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5">
        <div>
          <SectionHeader size="md">{copy.title}</SectionHeader>
          <p className="mt-1 text-sm text-muted-foreground">{title}</p>
        </div>
        <p className="rounded-control bg-accent px-2.5 py-1.5 font-mono text-xs tabular-nums text-muted-foreground">
          {recipe.height.toFixed(1)} m · {copy.armCount(recipe.arms)}
        </p>
      </div>
      <div className="relative h-[clamp(17rem,53dvh,38rem)] touch-none cursor-grab overflow-hidden bg-[#303943] active:cursor-grabbing"
        role="img" aria-label={`${copy.preview} · ${title}`}
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { x: event.clientX, y: event.clientY };
        }}
        onPointerMove={(event) => {
          const last = drag.current;
          if (!last || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
          const dx = event.clientX - last.x, dy = event.clientY - last.y;
          setView((previous) => ({
            ...previous, yaw: wrap(previous.yaw - dx * 0.6),
            pitch: Math.max(-22, Math.min(65, Math.round(previous.pitch + dy * 0.4))),
          }));
          drag.current = { x: event.clientX, y: event.clientY };
        }}
        onPointerUp={() => { drag.current = null; }}
        onLostPointerCapture={() => { drag.current = null; }}>
        <AssetStage asset={asset} view={view} light={light} clip="idle" playing={false} frameRef={frame} handleRef={stage}
          onFrame={noop} onReady={noop} unavailable={viewer.unavailable} />
      </div>
      <div className="space-y-2 border-t border-border px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={viewer.angle}>
            {([["frontView", 0], ["sideView", 90]] as const).map(([label, yaw]) => {
              const selected = view.yaw === yaw && view.pitch === 8;
              return <Button key={label} size="sm" variant={selected ? "default" : "outline"} className="pointer-coarse:min-h-11"
                aria-pressed={selected} onClick={() => setView((previous) => ({ ...previous, yaw, pitch: 8 }))}>{viewer[label]}</Button>;
            })}
            <Button size="sm" variant="ghost" className="pointer-coarse:min-h-11" onClick={() => setView(INITIAL_VIEW)}>{viewer.reset}</Button>
          </div>
          <Button size="sm" variant={light === "night" ? "default" : "outline"} className="pointer-coarse:min-h-11"
            aria-pressed={light === "night"} onClick={() => setLight(light === "night" ? "studio" : "night")}>{copy.night}</Button>
        </div>
        <p className="text-xs text-muted-foreground">{copy.guide}</p>
      </div>
    </MonoCard>

    <div className="min-w-0 space-y-4">
      <MonoCard role="region" aria-label={copy.design} className="space-y-3.5 p-4">
        <SectionHeader size="sm">{copy.design}</SectionHeader>
        <div role="group" aria-label={copy.style} className="grid grid-cols-2 gap-1.5">
          {LAMP_STYLES.map((style) => <Button key={style} size="sm" variant={recipe.style === style ? "default" : "outline"}
            className="min-h-9 px-1.5 pointer-coarse:min-h-11" aria-pressed={recipe.style === style}
            onClick={() => preset(style)}>{copy[style]}</Button>)}
        </div>
        <RangeField label={copy.height} value={recipe.height} {...LAMP_LIMITS.height} valueText={`${recipe.height.toFixed(1)} m`}
          onChange={(height) => setValue("height", height)} />
        <RangeField label={copy.reach} value={recipe.reach} {...LAMP_LIMITS.reach} valueText={`${recipe.reach.toFixed(2)} m`}
          onChange={(reach) => setValue("reach", reach)} />
        <div className="grid grid-cols-2 gap-2">
          <ChoiceField label={copy.arms} value={recipe.arms} options={[{ value: 1, label: copy.one }, { value: 2, label: copy.two }] as const}
            onChange={(arms) => setValue("arms", arms)} />
          <ChoiceField label={copy.shade} value={recipe.shade} options={LAMP_SHADES.map((value) => ({ value, label: copy[value] }))}
            onChange={(shade) => setValue("shade", shade)} />
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
          <ChoiceField label={copy.color} value={recipe.color} options={COLORS.map((value) => ({ value, label: copy[value] }))}
            onChange={(color) => setValue("color", color)} />
          <Button variant={recipe.lit ? "default" : "outline"} size="lg" className="px-2.5" aria-pressed={recipe.lit}
            onClick={() => setValue("lit", !recipe.lit)}>{copy.lit}</Button>
        </div>
        <Button size="sm" variant="ghost" className="pointer-coarse:min-h-11" onClick={() => preset(recipe.style)}>{copy.reset}</Button>
      </MonoCard>

      <MonoCard role="region" aria-label={copy.settings} className="space-y-2.5 p-4">
        <SectionHeader size="sm">{copy.settings}</SectionHeader>
        <p className="text-xs leading-relaxed text-muted-foreground">{copy.settingsHint}</p>
        <Button className="w-full pointer-coarse:min-h-11" disabled={exporting} onClick={() => void saveGlb()}>
          {exporting ? copy.exporting : copy.export}
        </Button>
        <div className="grid grid-cols-2 gap-2">
          <Button size="sm" variant="outline" className="px-1.5 pointer-coarse:min-h-11" onClick={() => {
            saveBlob(new Blob([serializeLampRecipe(recipe)], { type: "application/json" }), `${filename}.json`);
            setStatus({ message: copy.saved });
          }}>{copy.save}</Button>
          <Button size="sm" variant="outline" className="px-1.5 pointer-coarse:min-h-11" onClick={() => fileInput.current?.click()}>{copy.load}</Button>
          <Input ref={fileInput} type="file" hidden accept=".json,application/json" onChange={openRecipe} />
        </div>
        <p role="status" className={status ? `text-xs ${status.error ? "text-destructive" : "text-muted-foreground"}` : "sr-only"}>{status?.message}</p>
      </MonoCard>
    </div>
  </section>;
}
