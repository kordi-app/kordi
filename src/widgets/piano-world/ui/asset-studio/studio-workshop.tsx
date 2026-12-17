"use client";

import { lazy, Suspense, useCallback, useLayoutEffect, useRef, useState } from "react";
import { MonoCard } from "@/shared/ui/mono-card";
import type { StudioCopy } from "./copy";
import { LAMP_PRESETS } from "./lamp-recipe";
import type { PropAiClient } from "./prop-ai-client";
import type { AiWorkspace } from "./prop-ai-workshop";
import { changeProp, newPropHistory, type PropRecipe } from "./prop-recipe";
import type { StudioCreationPage } from "./studio-pages";

const WorkshopReview = lazy(() => import("./workshop-review").then((module) => ({ default: module.WorkshopReview })));
const AiWorkshop = lazy(() => import("./prop-ai-workshop").then((module) => ({ default: module.PropAiWorkshop })));
const PropBuilder = lazy(() => import("./prop-builder").then((module) => ({ default: module.PropBuilder })));
const LampWorkshop = lazy(() => import("./lamp-workshop").then((module) => ({ default: module.LampWorkshop })));

export function StudioWorkshop({ copy, page, aiClient, onPage, localRender }: {
  localRender: boolean;
  copy: StudioCopy;
  page: StudioCreationPage | null;
  aiClient?: PropAiClient;
  onPage: (page: StudioCreationPage) => void;
}) {
  // Keep the work in this shell when the canvas/editor is unmounted on navigation.
  const [aiWorkspace, setAiWorkspace] = useState<AiWorkspace>({ prompt: "" });
  const [lampRecipe, setLampRecipe] = useState(() => ({ ...LAMP_PRESETS.hall }));
  const [propHistory, setPropHistory] = useState(newPropHistory);
  const pendingBuilderFocus = useRef(false);
  const builderTitle = useCallback((node: HTMLHeadingElement | null) => {
    if (!node || !pendingBuilderFocus.current) return;
    pendingBuilderFocus.current = false;
    node.focus();
  }, []);

  useLayoutEffect(() => {
    if (page !== "builder") pendingBuilderFocus.current = false;
  }, [page]);

  function editDraft(recipe: PropRecipe) {
    setPropHistory((previous) => changeProp(previous, recipe));
    pendingBuilderFocus.current = true;
    onPage("builder");
  }

  if (page === null) return null;
  const recipe = page === "ai" ? aiWorkspace.draft : page === "builder" ? propHistory.recipe : lampRecipe;
  return <div className="min-w-0 lg:col-start-2 lg:row-start-1">
    {localRender && recipe && (recipe.kind === "street-lamp" || recipe.nodes.length > 0) &&
      <div className="mb-2 flex justify-end"><Suspense fallback={null}><WorkshopReview recipe={recipe} /></Suspense></div>}
    <Suspense fallback={<MonoCard role="status" className="p-4 text-sm text-muted-foreground">{copy.loading}</MonoCard>}>
      {page === "ai" ? <AiWorkshop client={aiClient} workspace={aiWorkspace} setWorkspace={setAiWorkspace} onEdit={editDraft} />
        : page === "builder" ? <PropBuilder history={propHistory} setHistory={setPropHistory} titleRef={builderTitle} />
        : <LampWorkshop recipe={lampRecipe} onRecipe={setLampRecipe} />}
    </Suspense>
  </div>;
}
