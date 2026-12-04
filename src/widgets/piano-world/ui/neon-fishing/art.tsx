"use client";

import { useEffect, useRef } from "react";
import { FISH, type Fish } from "../../lib/neon-fishing";

type Scene = "ready" | "waiting" | "bite" | "late" | Fish | "reel";

/** Tiny pixel illustrations drawn at native resolution, including the float's dipped position. */
export function FishingArt({ scene, wide = false }: { scene: Scene; wide?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const width = wide ? 300 : 62,
    height = wide ? 86 : 44;
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const rect = (x: number, y: number, w: number, h: number, c: string) => {
      ctx.fillStyle = c;
      ctx.fillRect(x, y, w, h);
    };
    const line = (x: number, y: number, x2: number, y2: number, c: string) => {
      ctx.strokeStyle = c;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + 0.5, y + 0.5);
      ctx.lineTo(x2 + 0.5, y2 + 0.5);
      ctx.stroke();
    };
    const poly = (points: number[][], c: string) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fill();
    };
    const ring = (x: number, y: number, r: number, c: string) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    };
    ctx.clearRect(0, 0, width, height);
    if (scene in FISH) {
      const fish = scene as Fish,
        c = FISH[fish].color,
        stout = fish === "smelt" ? 3 : fish === "amberjack" ? 7 : 9;
      poly(
        [
          [16, 21],
          [5, 14],
          [5, 28],
          [16, 23],
        ],
        c,
      );
      poly(
        [
          [14, 22],
          [21, 22 - stout],
          [36, 19 - stout],
          [47, 18],
          [53, 21],
          [51, 24],
          [38, 26 + stout / 2],
          [24, 26 + stout / 2],
        ],
        c,
      );
      poly(
        [
          [21, 21],
          [32, 16],
          [44, 18],
          [35, 20],
        ],
        "#dfefdf",
      );
      poly(
        [
          [25, 20 - stout / 2],
          [29, 12 - stout / 2],
          [35, 17 - stout / 2],
        ],
        c,
      );
      poly(
        [
          [25, 25],
          [30, 30],
          [31, 24],
        ],
        "#678e94",
      );
      if (fish === "wrasse") for (let i = 0; i < 3; i++) line(24 + i * 6, 17, 21 + i * 6, 25, "#a35672");
      if (fish === "amberjack") line(16, 22, 46, 20, "#a27839");
      rect(44, 19, 3, 3, "#26353e");
      rect(45, 19, 1, 1, "#fff5de");
      return;
    }
    if (scene === "reel") {
      poly(
        [
          [8, 33],
          [40, 12],
          [44, 12],
          [13, 37],
        ],
        "#b28d66",
      );
      poly(
        [
          [28, 20],
          [37, 14],
          [40, 16],
          [30, 25],
        ],
        "#debe79",
      );
      ring(36, 25, 10, "#293c47");
      ring(36, 25, 8, "#e8b763");
      ring(36, 25, 5, "#4b7480");
      ring(36, 25, 2, "#f1cb8c");
      line(40, 27, 47, 32, "#ead29b");
      rect(46, 31, 7, 3, "#a9c5bf");
      return;
    }
    rect(0, 0, width, 36, "#778e9e");
    rect(0, 17, width, 19, "#d0a194");
    rect(0, 28, width, 8, "#e3ba9a");
    ring(210, 24, 8, "#f4d7a2");
    poly(
      [
        [0, 20],
        [12, 22],
        [19, 26],
        [32, 26],
        [45, 33],
        [63, 34],
        [71, 38],
        [0, 38],
      ],
      "#516a70",
    );
    poly(
      [
        [0, 25],
        [14, 25],
        [22, 29],
        [32, 29],
        [47, 35],
        [51, 38],
        [0, 38],
      ],
      "#6b807b",
    );
    poly(
      [
        [248, 36],
        [264, 32],
        [271, 26],
        [275, 26],
        [283, 32],
        [295, 31],
        [300, 28],
        [300, 36],
      ],
      "#75848a",
    );
    for (const [x, y] of [
      [65, 12],
      [88, 18],
      [235, 13],
    ]) {
      line(x - 3, y, x, y + 2, "#546776");
      line(x, y + 2, x + 3, y, "#546776");
    }
    rect(0, 36, width, 50, "#244b5b");
    rect(0, 36, width, 2, "#63838b");
    for (let i = 0; i < 42; i++) {
      const x = (i * 79) % width,
        y = 40 + ((i * 17) % 43);
      rect(x, y, 3 + ((i * 3) % 13), 1, ["#417182", "#354f67", "#66868b", "#456b72"][i % 4]);
    }
    // A pier silhouetted in the near foreground, with the line hanging from its rod.
    poly(
      [
        [0, 68],
        [53, 68],
        [75, 76],
        [75, 80],
        [0, 80],
      ],
      "#785b55",
    );
    for (let i = 0; i < 6; i++) line(i * 12, 69, i * 12 + 11, 76, "#a17d6c");
    rect(0, 78, 75, 4, "#3d424a");
    rect(48, 79, 5, 7, "#303e45");
    line(21, 69, 62, 27, "#cfac78");
    line(62, 27, 80, 20, "#cbbca0");
    line(80, 20, 96, 18, "#bfc5bc");
    const fx = 155,
      fy = scene === "bite" ? 63 : 55;
    if (scene === "ready" || scene === "late") {
      line(96, 18, 105, 44, "#b2c0b6");
      return;
    }
    line(96, 18, fx, fy, "#a2b8ac");
    rect(fx - 13, fy + 5, 25, 1, "#79a9a9");
    rect(fx - 7, fy + 7, 13, 1, "#507d88");
    rect(fx - 1, fy - 8, 2, 7, "#efd8ac");
    rect(fx - 3, fy - 3, 6, 5, "#ed8578");
    rect(fx - 2, fy + 2, 4, 3, "#f2dab1");
    if (scene === "bite") {
      line(fx - 10, fy - 8, fx - 14, fy - 13, "#fee3a6");
      line(fx + 9, fy - 8, fx + 13, fy - 15, "#fee3a6");
    }
  }, [scene, width, height]);
  return (
    <canvas
      ref={canvas}
      width={width}
      height={height}
      aria-hidden="true"
      className={
        wide
          ? "block h-auto w-full [image-rendering:pixelated]"
          : "h-11 w-[62px] shrink-0 [image-rendering:pixelated]"
      }
    />
  );
}
