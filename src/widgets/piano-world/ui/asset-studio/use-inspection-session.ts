"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import {
  DEFAULT_APPEARANCE, EMPTY_TAILOR_LOOK, HAT_IDS, TAILOR_STOCK, equippedHeadwear, type Appearance, type TailorLook, type TailorSlot,
} from "@/entities/character/catalog";
import type { Fish } from "../../lib/neon-fishing";
import type { CatPreviewMotion } from "../piano-cat-asset";
import { CROWNS, HOME_VIEW, type Asset, type CrownId, type Light, type StageHandle } from "./asset-stage";
import type { StudioCopy } from "./copy";
import { clamp, createInspectionCursor, type InspectionMode } from "./inspection-controls";
import type { Clip } from "./motion";
import type { NodeRow, Selection, Transform, XYZ } from "./scene-editor";
import { defaultInspection, type StudioInspectPage } from "./studio-pages";
import { downloadStudioFile } from "./studio-ui";
import { PORTALS, PROPS, libraryKey, modelGroup, type LibraryItem } from "./world-library";

const isCrown = (item: string | null): item is CrownId => item !== null && Object.hasOwn(CROWNS, item);
function initialView(item: LibraryItem) {
  if (item.kind === "region") return { ...HOME_VIEW, pitch: 34 };
  if (item.kind === "prop" && (item.id === "neonAlley" || item.id === "neonSequencer" || item.id === "lounge")) {
    return { ...HOME_VIEW, pitch: 28 };
  }
  return HOME_VIEW;
}

export function useInspectionSession(copy: StudioCopy, locale: "ko" | "en") {
  const character = useTranslations("character");
  const fishName = useTranslations("neonFishing");
  const regionName = useTranslations("home.world.regions");
  const [item, setItem] = useState<LibraryItem>(() => defaultInspection("characters"));
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [appearance, setAppearance] = useState(DEFAULT_APPEARANCE);
  const [tailoring, setTailoring] = useState(EMPTY_TAILOR_LOOK);
  const [crownOnly, setCrownOnly] = useState(false);
  const [view, setView] = useState(HOME_VIEW);
  const [light, setLight] = useState<Light>("studio");
  const [clip, setClip] = useState<Clip>("idle");
  const [playing, setPlaying] = useState(false);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [mode, setMode] = useState<InspectionMode>("camera");
  const [active, setActive] = useState(false);
  const [catMotion, setCatMotion] = useState<CatPreviewMotion>("walk");
  const [nodes, setNodes] = useState<NodeRow[]>([]);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [transform, setTransform] = useState<Transform | null>(null);
  const [cursor] = useState(createInspectionCursor);
  const stage = useRef<StageHandle>(null);
  const previewHeading = useRef<HTMLDivElement>(null);
  const focusPreview = useRef(false);

  useLayoutEffect(() => {
    if (galleryOpen || !focusPreview.current) return;
    focusPreview.current = false;
    previewHeading.current?.focus();
  }, [galleryOpen]);

  const inspectPage: StudioInspectPage = modelGroup(item) ?? "maps";
  const headwear = equippedHeadwear(appearance.hat, tailoring);
  const canIsolateCrown = isCrown(headwear);
  const isolatedCrown = item.kind === "character" && crownOnly && canIsolateCrown ? headwear : null;
  const previewClip = isolatedCrown ? "idle" : clip;
  const asset = useMemo<Asset>(() => {
    if (isolatedCrown) return { kind: "crown", id: isolatedCrown };
    return item.kind === "character" ? { kind: "character", appearance, tailoring } : item;
  }, [appearance, isolatedCrown, item, tailoring]);

  function itemName(entry: LibraryItem) {
    if (entry.kind === "character") return "Kordi";
    if (entry.kind === "pet") return character("pet.moon-whale");
    if (entry.kind === "fish") return fishName(entry.id);
    if (entry.kind === "region") return regionName(entry.id);
    if (entry.kind === "prop") return PROPS[entry.id][locale === "ko" ? 0 : 1];
    const portal = PORTALS.find(({ id }) => id === entry.id);
    return portal ? `${regionName(portal.from)} → ${regionName(portal.portal.to)}` : copy.portal;
  }

  const name = isolatedCrown ? character(`hat.${isolatedCrown}`) : itemName(item);
  const id = "id" in asset ? asset.id : item.kind === "pet" ? "moon-whale" : [
    "kordi", appearance.body, appearance.face, tailoring.headwear ?? appearance.hat,
    tailoring.garment, tailoring.trinket ?? appearance.accessory, appearance.pet,
  ].filter(Boolean).join("-");
  const selectedNode = selection ? nodes.find((node) => node.id === selection.id) : undefined;
  const editTarget = selectedNode ? selection : null;

  function clearSelection() {
    setSelection(null);
    setTransform(null);
  }

  function chooseObject(next: Selection) {
    setSelection(next);
    setTransform(stage.current?.read(next) ?? null);
  }

  function editObject(target: Selection, next: Transform) {
    stage.current?.set(target, next);
    setTransform(next);
  }

  function seek(next: number) {
    setPlaying(false);
    cursor.seek(next);
    stage.current?.redraw();
  }

  function chooseItem(next: LibraryItem) {
    setGalleryOpen(false);
    if (libraryKey(item) === libraryKey(next)) return;
    setItem(next);
    setStatus("");
    setActive(false);
    setCatMotion("walk");
    setCrownOnly(false);
    clearSelection();
    setView(initialView(next));
    setClip(next.kind === "pet" || next.kind === "fish" ? "swim" : "idle");
    seek(0);
  }

  function chooseCategory(next: StudioInspectPage) {
    if (next !== inspectPage) chooseItem(defaultInspection(next));
  }

  function toggleGallery() {
    if (galleryOpen) {
      focusPreview.current = true;
      setGalleryOpen(false);
      return;
    }
    setPlaying(false);
    clearSelection();
    setGalleryOpen(true);
  }

  function chooseFish(id: Fish) {
    focusPreview.current = true;
    chooseItem({ kind: "fish", id });
  }

  function wear<Field extends keyof Appearance>(field: Field, value: Appearance[Field]) {
    setAppearance((prev) => ({ ...prev, [field]: value }));
  }

  function fit<Slot extends TailorSlot>(slot: Slot, value: TailorLook[Slot]) {
    setTailoring((prev) => ({ ...prev, [slot]: value }));
  }

  function chooseHeadwear(next: NonNullable<typeof headwear> | "") {
    wear("hat", HAT_IDS.find((item) => item === next) ?? null);
    fit("headwear", TAILOR_STOCK.headwear.find((item) => item === next) ?? null);
    if (crownOnly && next !== headwear) {
      clearSelection();
      setStatus("");
      if (!isCrown(next)) setCrownOnly(false);
    }
  }

  function toggleCrownPreview() {
    setCrownOnly(!crownOnly);
    setPlaying(false);
    setStatus("");
    clearSelection();
  }

  function resetView() {
    stage.current?.focus(null);
    setView(initialView(item));
  }

  function focusSelection() {
    if (!editTarget) return;
    stage.current?.focus(editTarget);
    setView({ ...HOME_VIEW, zoom: 100 });
  }

  function resetSelection() {
    if (editTarget) setTransform(stage.current?.reset(editTarget) ?? null);
  }

  function changeCoordinate(field: keyof Transform, index: number, value: number) {
    if (!editTarget || !transform) return;
    const values: XYZ = [...transform[field]];
    values[index] = clamp(value, -10000, 10000);
    editObject(editTarget, { ...transform, [field]: values });
  }

  function savePng() {
    const handle = stage.current;
    if (!handle) return;
    const heldFrame = isolatedCrown ? 0 : Math.floor(cursor.frame.current);
    if (!isolatedCrown) seek(heldFrame);
    setStatus("");
    setSaving(true);
    handle.png((blob) => {
      setSaving(false);
      if (!blob) { setStatus(copy.saveError); return; }
      downloadStudioFile(blob, `${id}-${light}-${previewClip}-${heldFrame}-yaw${view.yaw}-pitch${view.pitch}-zoom${view.zoom}.png`);
      setStatus(copy.saved);
    });
  }

  return {
    inspectPage,
    pause: () => setPlaying(false),
    library: { item, galleryOpen, chooseItem, chooseCategory, toggleGallery, chooseFish, itemName, regionName, fishName },
    selection: { nodes, editTarget, selectedNode, transform, chooseObject, clearSelection, editObject, focusSelection, resetSelection, changeCoordinate },
    equipment: { appearance, tailoring, headwear, crownOnly, canIsolateCrown, chooseHeadwear, wear, fit, toggleCrownPreview },
    preview: {
      asset, name, id, isolatedCrown, stage, previewHeading, view, setView, resetView, light, setLight,
      cursor, clip, previewClip, chooseClip: (next: Clip) => { setClip(next); seek(0); },
      seek, playing, setPlaying, ready, setReady, saving, savePng, status,
      mode, setMode, active, setActive, catMotion, setCatMotion, setNodes,
    },
  };
}

export type InspectionSession = ReturnType<typeof useInspectionSession>;
