"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale } from "next-intl";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/shared/ui/dialog";
import { exportLamp } from "./lamp-export";
import type { LampRecipe } from "./lamp-recipe";
import { safePropFilename, type PropRecipe } from "./prop-recipe";
import { exportProp } from "./prop-export";
import { StudioModelPreview, type StudioSnapshot } from "./studio-session-preview";

export function WorkshopReview({ recipe }: { recipe: PropRecipe | LampRecipe }) {
  const locale = useLocale() === "ko" ? "ko" : "en";
  const label = locale === "ko" ? "검수 및 렌더" : "Review and render";
  const [model, setModel] = useState<{ snapshot: StudioSnapshot; url: string }>();
  const [failed, setFailed] = useState(false);
  const request = useRef(0);
  useEffect(() => () => { request.current++; }, []);
  useEffect(() => () => { if (model) URL.revokeObjectURL(model.url); }, [model]);

  async function preview(open: boolean) {
    const id = ++request.current;
    setFailed(false);
    setModel(undefined);
    if (!open) return;
    try {
      const lamp = recipe.kind === "street-lamp";
      const name = lamp ? "kordi-lamp-" + recipe.style : safePropFilename(recipe.title);
      const blob = await (lamp ? exportLamp(recipe) : exportProp(recipe));
      if (request.current !== id) return;
      setModel({ url: URL.createObjectURL(blob), snapshot: {
        file: name + ".glb", label: lamp ? name : recipe.title || name, bytes: blob.size,
        revision: crypto.randomUUID(), publishedAt: new Date().toISOString(),
      } });
    } catch { if (request.current === id) setFailed(true); }
  }

  return <Dialog onOpenChange={preview}>
    <DialogTrigger render={<Button type="button" size="sm" variant="outline" />}>{label}</DialogTrigger>
    <DialogContent className="max-h-[94dvh] overflow-y-auto sm:max-w-[min(72rem,94vw)]">
      <DialogTitle>{label}</DialogTitle>
      {model ? <StudioModelPreview key={model.snapshot.revision} locale={locale} snapshot={model.snapshot} modelUrl={model.url} />
        : <p role="status">{failed ? (locale === "ko" ? "GLB를 만들지 못했어요." : "GLB export failed.")
          : (locale === "ko" ? "GLB 만드는 중…" : "Preparing GLB…")}</p>}
    </DialogContent>
  </Dialog>;
}
