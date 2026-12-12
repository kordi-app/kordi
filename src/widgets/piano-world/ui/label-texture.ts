"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";

/**
 * Outlined player names and rounded emote bubbles, drawn to canvas
 * without loading a 3D font. Disposed when the text changes or
 * the owner unmounts.
 */
export function useLabelTexture(text: string, { background = "rgba(252, 251, 248, 0.92)", color = "#2a2521", nameTag = false } = {}) {
  const label = useMemo(() => {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d")!;
    const font = nameTag ? "700 44px system-ui, sans-serif" : "600 44px system-ui, sans-serif";
    ctx.font = font;
    const width = Math.ceil(ctx.measureText(text).width) + 48;
    canvas.width = width;
    canvas.height = 76;
    ctx.font = font;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (nameTag) {
      ctx.lineJoin = "round";
      ctx.lineWidth = 8;
      ctx.strokeStyle = "rgba(39,33,27,.78)";
      ctx.shadowColor = "rgba(22,19,15,.5)";
      ctx.shadowBlur = 6;
      ctx.shadowOffsetY = 4;
      ctx.strokeText(text, width / 2, 40);
      ctx.shadowColor = "transparent";
    } else {
      ctx.fillStyle = background;
      ctx.beginPath();
      ctx.roundRect(0, 0, width, 76, 38);
      ctx.fill();
    }
    ctx.fillStyle = nameTag ? "#fffaf0" : color;
    ctx.fillText(text, width / 2, 40);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return { texture, aspect: width / 76 };
  }, [text, background, color, nameTag]);

  useEffect(() => () => label.texture.dispose(), [label]);
  return label;
}
