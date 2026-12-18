import { Color, Group, InstancedMesh, Mesh, PerspectiveCamera, RingGeometry, Sprite, Vector3 } from "three";
import { expect, it, vi } from "vitest";
import { createHunt, formingTime, stepHunt } from "../../engine/meadow-hunt";
import { buildBattle } from "./battle";
import { createDamageNumbers } from "./damage-numbers";

function encounter() {
  const source = new Group();
  for (const name of ["Jelly", "Sprout", "Heart"]) {
    const part = new Mesh();
    part.name = name;
    source.add(part);
  }
  const h = createHunt();
  h.monsters.length = 1;
  const view = buildBattle(source, h, source);
  const p = new Vector3(0, 1.66, 10);
  const tick = (dt: number) => {
    stepHunt(h, dt, p, 0, true);
    view.step(p, dt);
  };
  return { h, view, tick, p, slime: h.monsters[0] };
}

it("keeps ground markers and labels out of the scene and splashes on player injury", () => {
  const { h, view, tick } = encounter();
  try {
    tick(formingTime);
    h.facing = Math.PI;
    h.buffer = "cut";
    const sources = new Set<string>();
    for (let frame = 0; frame < 90; frame++) {
      tick(1 / 60);
      for (const hit of h.hits) sources.add(hit.source);
      view.group.traverseVisible((object) => {
        expect(object).not.toBeInstanceOf(Sprite);
        if (object instanceof Mesh) expect(object.geometry).not.toBeInstanceOf(RingGeometry);
        if (object instanceof InstancedMesh && h.hits.some((event) => event.source === "slime")) {
          expect(object.count).toBeGreaterThan(0);
          const tint = new Color();
          for (let i = 0; i < object.count; i++) {
            object.getColorAt(i, tint);
            expect(tint.g).toBeGreaterThan(tint.r);
          }
        }
      });
    }
    expect(sources).toEqual(new Set(["player", "pet", "slime"]));
    expect(h.hp).toBe(95);
  } finally {
    view.dispose();
  }
});

it("updates only live splash instances and keeps the last frame while paused", () => {
  const { h, p, tick, view } = encounter();
  try {
    const shards = view.group.children.find(child => child instanceof InstancedMesh) as InstancedMesh;
    tick(formingTime);
    expect(shards.visible).toBe(false);
    h.facing = Math.PI;
    h.buffer = "cut";
    tick(.12);
    expect(shards.count).toBe(10);
    expect(shards.instanceMatrix.updateRanges).toEqual([{ start: 0, count: 10 * 16 }]);
    expect(shards.instanceColor?.updateRanges).toEqual([{ start: 0, count: 10 * 3 }]);
    const version = shards.instanceMatrix.version;
    view.step(p, 0);
    expect(shards.instanceMatrix.version).toBe(version);
    tick(.03);
    expect(shards.count).toBe(8);
    expect(shards.instanceMatrix.updateRanges).toEqual([{ start: 0, count: 8 * 16 }]);
    tick(.3);
    expect(shards.visible).toBe(false);
  } finally {
    view.dispose();
  }
});

it("shows actual sword and pet hits in the HUD, then expires them without showing the counterattack", () => {
  const { h, view, tick } = encounter();
  const numbers = createDamageNumbers();
  const camera = new PerspectiveCamera(45, 1, 0.1, 150);
  camera.position.set(0, 12, 24);
  camera.lookAt(0, 1, 10);
  const created: HTMLSpanElement[] = [];
  const remove = vi.fn();
  vi.stubGlobal("document", {
    createElement: (tag: string) => tag === "div"
      ? { append: (node: HTMLSpanElement) => created.push(node), replaceChildren: vi.fn() }
      : { dataset: {}, style: {}, remove },
  });
  try {
    numbers.attach(document.createElement("div"));
    tick(formingTime);
    h.damageRandom = () => 0;
    h.facing = Math.PI;
    h.buffer = "cut";
    const expected: string[] = [];
    for (let frame = 0; frame < 90; frame++) {
      tick(1 / 60);
      numbers.step(h, camera, { width: 600, height: 600 }, true);
      for (const hit of h.hits) if (hit.source !== "slime") expected.push(String(hit.damage));
    }
    expect(h.hp).toBe(95);
    expect(created.map(node => node.dataset.kind)).toEqual(["cut", "pet"]);
    expect(created.map(node => node.dataset.critical)).toEqual(["true", undefined]);
    expect(created.map(node => node.textContent)).toEqual(expected);
    expect(remove).toHaveBeenCalledTimes(2);
  } finally {
    numbers.attach(null);
    vi.unstubAllGlobals();
    view.dispose();
  }
});

it("grows at home on entry and respawn, with no contact or targeting before the body settles", () => {
  const { h, slime, tick, p, view } = encounter();
  try {
    const holder = view.group.children.find((child) => child instanceof Group)!;
    const body = holder.children[0];
    p.z = slime.home.z + 0.5;
    h.facing = Math.PI;
    for (const arrival of ["entry", "respawn"]) {
      if (arrival === "respawn") {
        Object.assign(slime, { hp: 0, dead: 6, x: 2, height: 1, hurt: 0.25 });
        tick(5);
        expect(holder.visible).toBe(false);
        tick(1 - formingTime);
      }
      h.buffer = "cut";
      tick(0.16);
      expect(holder.visible).toBe(true);
      expect(holder.position.x).toBe(slime.home.x);
      expect(body.position.y).toBe(0);
      expect(body.scale.x).toBeGreaterThan(body.scale.y);
      expect(body.scale.y).toBeLessThan(0.2);
      expect(h.pet).toBeNull();
      tick(0.3);
      expect(body.scale.y).toBeGreaterThan(1.05);
      tick(formingTime - 0.47);
      expect(slime.hp).toBe(0);
      expect(h.hp).toBe(100);
      tick(0.011);
      expect(slime.hp).toBe(30);
      expect(h.hp).toBe(95);
      expect(body.scale.y).toBeCloseTo(1, 1);
      h.hp = 100;
    }
  } finally {
    view.dispose();
  }
});
