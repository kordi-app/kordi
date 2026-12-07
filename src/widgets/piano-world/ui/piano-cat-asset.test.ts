import { readFileSync } from "node:fs";
import { AnimationMixer, Vector3, type Bone, type SkinnedMesh } from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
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
    expect(coat.skeleton.bones).toHaveLength(27);
    const paw = coat.skeleton.bones.find((bone) => bone.name.replace(/[._]/g, "") === "ForeLPaw") as Bone;
    expect(paw).toBeDefined();
    const walk = animations.find((animation) => animation.name === "Walk")!;
    const mixer = new AnimationMixer(scene);
    mixer.clipAction(walk).play();
    const sample = (phase: number) => {
      mixer.setTime(phase * walk.duration);
      scene.updateMatrixWorld(true);
      return paw.getWorldPosition(new Vector3());
    };
    const contact = sample(.10), pushOff = sample(.52), lifted = sample(.82);
    expect(contact.y).toBeCloseTo(pushOff.y, 2);
    expect(contact.z - pushOff.z).toBeCloseTo(.54 * (.52 - .10), 1);
    expect(lifted.y).toBeGreaterThan(contact.y + .07);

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
