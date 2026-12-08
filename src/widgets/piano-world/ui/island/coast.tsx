"use client";

import { useEffect, useMemo } from "react";
import { DataTexture, LinearFilter } from "three";
import { Ground } from "./ground";
import { useHallFallsMeshes } from "./hall-falls-assets";
import { COAST_ROCK_STRIDE } from "./coast-rocks";
import { buildSurfContact, SURF_ATLAS } from "./surf-contact";
import { SurfSpray } from "./surf-spray";
import { quality } from "../quality";

export function Coast() {
  const models = useHallFallsMeshes();
  const surf = useMemo(() => {
    if (!models) return null;
    const { data, impacts } = buildSurfContact(models, COAST_ROCK_STRIDE);
    const atlas = new DataTexture(data, SURF_ATLAS.columns, SURF_ATLAS.rows);
    atlas.minFilter = atlas.magFilter = LinearFilter;
    atlas.needsUpdate = true;
    return { atlas, impacts };
  }, [models]);
  useEffect(() => () => surf?.atlas.dispose(), [surf]);
  return <>
    <Ground surfAtlas={surf?.atlas} />
    {surf && quality.tier !== "minimal" && surf.impacts.length > 0 && <SurfSpray impacts={surf.impacts} />}
  </>;
}
