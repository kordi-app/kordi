import { Vector3, type Camera } from "three";
import { fieldHeight } from "../../engine/meadow";
import type { Hunt } from "../../engine/meadow-hunt";

const lifetime = 0.78;

function impactScale(t: number) {
  // Snap out to full size in about 65ms, then settle over the next 115ms.
  if (t < .085) return .76 + 5 * t;
  return 1 + .185 * Math.max(0, 1 - (t - .085) / .15) ** 2;
}

type NumberPop = {
  node: HTMLSpanElement;
  origin: Vector3;
  start: number;
  size: number;
  width: number;
  lift: number;
  x: number;
  y: number;
};

/** The HUD owns the layer. Only live numbers need transforms during a camera turn. */
export function createDamageNumbers() {
  let root: HTMLDivElement | null = null;
  const active: NumberPop[] = [];
  const point = new Vector3();

  function step(h: Hunt, camera: Camera, viewport: { width: number; height: number }, reduced: boolean) {
    if (!root) return;
    const { width, height } = viewport;
    for (const hit of h.hits) {
      if (hit.source === "slime") continue;
      const kind = hit.source === "pet" ? "pet" : h.impact?.stage === 3 ? "chord" : "cut";
      const scale = kind === "pet" ? .78 : kind === "chord" ? 1.16 : 1;
      const size = Math.round(Math.max(26, Math.min(36, height * .042)) * scale * (hit.critical ? 1.25 : 1));
      const node = document.createElement("span");
      node.dataset.kind = kind;
      if (hit.critical) node.dataset.critical = "true";
      const text = String(hit.damage);
      node.dataset.amount = text;
      node.textContent = text;
      node.style.fontSize = size + "px";
      root.append(node);
      // Anchor at impact, including the last strike after the body has disappeared.
      const y = fieldHeight(hit.x, hit.z) + h.slimes[hit.target].height + 1.7;
      active.unshift({
        node, origin: new Vector3(hit.x, y, hit.z), start: h.time,
        size, width: size * (.66 * text.length + .3), lift: 0, x: 0, y: 0,
      });
    }

    if (!active.length) return;
    camera.updateMatrixWorld();
    for (let i = 0; i < active.length; i++) {
      const pop = active[i];
      const { node, size } = pop;
      const t = (h.time - pop.start) / lifetime;
      if (t >= 1) {
        node.remove();
        active.splice(i--, 1);
        continue;
      }
      point.copy(pop.origin).project(camera);
      node.hidden = Math.abs(point.z) > 1 || Math.abs(point.x) > 1;
      if (node.hidden) continue;
      const edge = pop.width / 2 + 4;
      const offset = node.dataset.kind === "pet" ? size * .72 : 0;
      pop.x = Math.max(edge, Math.min(width - edge, (point.x + 1) * width / 2 + offset));
      const top = (1 - point.y) * height / 2 - size * .55;
      const rise = reduced ? 0 : size * (1 - (1 - t) ** 3) * 1.2;
      pop.lift = Math.max(pop.lift, rise);
      // A newer hit stays close to its target. Move older numbers up, never back
      // down when a pet hit or another target crosses their path on screen.
      for (let j = 0; j < i; j++) {
        const other = active[j];
        if (other.node.hidden || Math.abs(pop.x - other.x) >= (pop.width + other.width) / 2) continue;
        const gap = (size + other.size) * .52;
        if (Math.abs(top - pop.lift - other.y) < gap) {
          pop.lift = top - other.y + gap + 1;
          j = -1;
        }
      }
      pop.y = top - pop.lift;
      const scale = reduced ? 1 : impactScale(t);
      node.style.transform = `translate3d(${Math.round(pop.x)}px,${Math.round(pop.y)}px,0) translate(-50%,-50%) scale(${scale}) skewX(-9deg)`;
      node.style.opacity = String(Math.min(1, (1 - t) / .31));
    }
  }

  return {
    step,
    attach(element: HTMLDivElement | null) {
      root?.replaceChildren();
      active.length = 0;
      root = element;
    },
  };
}
