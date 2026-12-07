"use client";

import { Box, ChevronDown, LampDesk, Map, PanelLeft, PawPrint, Shapes, Sparkles, UserRound } from "lucide-react";
import { useId, useRef, useState } from "react";
import { Button } from "@/shared/ui/button";
import { SidebarGroup, SidebarGroupLabel, SidebarMenu, SidebarMenuItem } from "@/shared/ui/sidebar";
import type { StudioCopy } from "./copy";
import type { ModelGroup } from "./world-library";

export type StudioInspectPage = ModelGroup | "maps";
export type StudioCreationPage = "ai" | "builder" | "preset";
export type StudioPage = StudioInspectPage | StudioCreationPage;

const INSPECT = [
  { id: "characters", icon: UserRound },
  { id: "creatures", icon: PawPrint },
  { id: "maps", icon: Map },
  { id: "props", icon: Box },
] as const;

const CREATE = [
  { id: "ai", icon: Sparkles },
  { id: "builder", icon: Shapes },
  { id: "preset", icon: LampDesk },
] as const;

export function isCreationPage(page: StudioPage): page is StudioCreationPage {
  return CREATE.some(({ id }) => id === page);
}

export function StudioNavigation({ copy, labels, page, onChoose }: {
  copy: StudioCopy;
  labels: Record<StudioPage, string>;
  page: StudioPage;
  onChoose: (page: StudioPage) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  function closeMenu() {
    if (!expanded) return;
    if (toggle.current?.getClientRects().length) toggle.current.focus();
    setExpanded(false);
  }

  return <div onKeyDown={(event) => {
    if (event.key === "Escape" && expanded && toggle.current?.getClientRects().length) {
      event.stopPropagation();
      closeMenu();
    }
  }}>
    <Button ref={toggle} type="button" variant="outline" size="lg" aria-controls={menuId} aria-expanded={expanded}
      className="w-full justify-between px-3 lg:hidden" onClick={() => setExpanded(!expanded)}>
      <span className="inline-flex min-w-0 items-center gap-2">
        <PanelLeft aria-hidden="true" />
        <span>{copy.menu}</span>
        <span aria-hidden="true" className="text-muted-foreground">/</span>
        <span className="truncate text-muted-foreground">{labels[page]}</span>
      </span>
      <ChevronDown aria-hidden="true" className={expanded ? "rotate-180" : undefined} />
    </Button>
    <nav id={menuId} aria-label={copy.workspace} className={`${expanded ? "mt-2" : "hidden"} rounded-card border border-sidebar-border bg-sidebar text-sidebar-foreground lg:mt-0 lg:block`}>
      {[
        { title: copy.inspectWorkspace, entries: INSPECT },
        { title: copy.workshop, entries: CREATE },
      ].map(({ title, entries }, index) => <SidebarGroup key={title}
        role="group" aria-labelledby={`${menuId}-group-${index}`} className="p-2.5 sm:p-3 [&+&]:border-t [&+&]:border-sidebar-border">
        <SidebarGroupLabel id={`${menuId}-group-${index}`} className="h-7 px-2.5 font-semibold text-muted-foreground">
          {title}
        </SidebarGroupLabel>
        <SidebarMenu className="gap-0.5">
          {entries.map(({ id, icon: Icon }) => <SidebarMenuItem key={id}>
            <Button type="button" size="sm" variant="ghost" aria-current={page === id ? "page" : undefined}
              className="relative h-10 w-full justify-start rounded-control px-2.5 text-sm text-sidebar-foreground hover:bg-sidebar-accent aria-[current=page]:bg-sidebar-accent aria-[current=page]:font-semibold pointer-coarse:min-h-11"
              onClick={() => {
                closeMenu();
                onChoose(id);
              }}>
              <Icon aria-hidden="true" className="size-4" strokeWidth={1.7} />
              {labels[id]}
              {page === id && <span aria-hidden="true" className="ms-auto size-1.5 shrink-0 rounded-full bg-sidebar-primary" />}
            </Button>
          </SidebarMenuItem>)}
        </SidebarMenu>
      </SidebarGroup>)}
    </nav>
  </div>;
}
