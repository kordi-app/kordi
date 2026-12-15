import { readFileSync } from "node:fs";
import { AnimationMixer, Vector3, type Bone, type SkinnedMesh } from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { CAT_STRIDE } from "../engine/cat-walk";
import { describe, expect, it } from "vitest";

const asset = new URL("../../../../public/world/models/piano-tabby.glb", import.meta.url);

describe("Blender tabby export", () => {
  it("loads the actual runtime skin and keeps the walking paw planted before lifting", async () => {
    const bytes = Uint8Array.from(readFileSync(asset)).buffer;
    const { scene, animations } = await new Promise<GLTF>((resolve, reject) => new GLTFLoader().parse(bytes, "", resolve, reject));
    expect(animations.map(({ name }) => name).sort()).toEqual(["Idle", "Pet", "Sit", "Walk"]);
    const rigs: SkinnedMesh[] = [];
    scene.traverse((object) => { if ((object as SkinnedMesh).isSkinnedMesh) rigs.push(object as SkinnedMesh); });
    const coat = rigs.toSorted((a, b) => b.geometry.attributes.position.count - a.geometry.attributes.position.count)[0];
    expect(coat.geometry.getAttribute("skinWeight").count).toBeGreaterThan(10000);
    expect(coat.skeleton.bones).toHaveLength(29);
    expect(rigs.filter(mesh => mesh.morphTargetDictionary?.Blink !== undefined)).toHaveLength(4);
    const paw = coat.skeleton.bones.find((bone) => bone.name.replace(/[._]/g, "") === "ForeLPaw") as Bone;
    expect(paw).toBeDefined();
    const walk = animations.find((animation) => animation.name === "Walk")!;
    const mixer = new AnimationMixer(scene);
    mixer.clipAction(walk).play();
    const sample = (phase: number, bone = paw) => {
      mixer.setTime(phase * walk.duration);
      scene.updateMatrixWorld(true);
      return bone.getWorldPosition(new Vector3());
    };
    const contact = sample(.10), pushOff = sample(.52), lifted = sample(.82);
    expect(contact.y).toBeCloseTo(pushOff.y, 2);
    expect(contact.z - pushOff.z).toBeCloseTo(CAT_STRIDE * (.52 - .10), 3);
    expect(lifted.y).toBeGreaterThan(contact.y + .07);

    const joint = (name: string) => coat.skeleton.bones.find(bone => bone.name.replace(/[._]/g, "") === name)!;
    for (const side of ["L", "R"]) {
      const start = side === "L" ? 0 : .5;
      const fore = joint(`Fore${side}Paw`);
      const hind = joint(`Hind${side}Paw`);
      const footfall = (bone: Bone, phase: number) => {
        const position = sample(phase, bone);
        position.z += phase * CAT_STRIDE;
        return position;
      };
      // Same-side feet touch the same ground, including across the loop boundary.
      const print = footfall(fore, start);
      expect(footfall(hind, start + .72).distanceTo(print)).toBeLessThan(.002);
      for (const stance of [.1, .3, .55]) {
        expect(footfall(fore, start + stance).distanceTo(print)).toBeLessThan(.002);
        expect(footfall(hind, start + .72 + stance).distanceTo(print)).toBeLessThan(.002);
      }
      expect(sample(start + .72, joint(`Hind${side}Hock`)).y).toBeGreaterThan(print.y + .08);
    }
    const heights = Array.from({ length: 36 }, (_, i) => sample(i / 36, joint("Head")).y);
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(.01);

    const pelvis = coat.skeleton.bones.find((bone) => bone.name === "Pelvis")!;
    mixer.stopAllAction();
    const sit = animations.find((animation) => animation.name === "Sit")!;
    mixer.clipAction(sit).play();
    mixer.setTime(0);
    scene.updateMatrixWorld(true);
    const standing = pelvis.getWorldPosition(new Vector3()).y;
    mixer.setTime(sit.duration * .75);
    scene.updateMatrixWorld(true);
    expect(pelvis.getWorldPosition(new Vector3()).y).toBeLessThan(standing - .18);
  });
});
