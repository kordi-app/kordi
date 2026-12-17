import { expect, it } from "vitest";
import { BoxGeometry, InstancedMesh, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, type WebGLRenderer } from "three";
import { markModel } from "@/shared/lib/model-source";
import { AssetCapture } from "./asset-capture";

function setup() {
  const scene = new Scene(), camera = new PerspectiveCamera(), mirror = new PerspectiveCamera();
  const geometry = new BoxGeometry(), material = new MeshBasicMaterial();
  markModel(geometry, "models/tree.glb", "low");
  const mesh = new InstancedMesh(geometry.clone(), material, 5);
  const render = { calls: 0, triangles: 0 };
  const draw = () => { render.calls++; render.triangles += 60; };
  const gl = { info: { render }, renderBufferDirect: draw } as unknown as WebGLRenderer;
  function submit(view = camera, root: Scene | null = scene, object: Mesh = mesh) {
    gl.renderBufferDirect(view, root!, object.geometry, material, object, geometry.groups[0]);
  }
  const sample = new AssetCapture();
  const begin = (now: number) => sample.begin(gl, camera, now, "hall", "high");
  const end = () => sample.end({ ...render, cpuMs: 3, dpr: 1, players: 2, x: 0, y: 0, z: 0, yaw: 0 }, null);
  return { sample, render, gl, begin, end, submit, draw, mirror, camera, scene };
}

it("counts submitted draws per pass, deduplicates mesh groups and includes absent frames", () => {
  const { gl, sample, begin, end, submit, draw, render, mirror, camera, scene } = setup();
  begin(0);
  expect(gl.renderBufferDirect).toBe(draw);
  sample.start();
  begin(100);
  submit();
  submit();
  submit(mirror);
  submit(mirror, null);
  submit(camera, scene, new Mesh(new BoxGeometry()));
  end();
  expect(gl.renderBufferDirect).toBe(draw);
  render.triangles = render.calls = 0;
  begin(1800);
  end();
  begin(3100);
  expect(sample.recording).toBe(false);
  expect(gl.renderBufferDirect).toBe(draw);
  expect(sample.report).toMatchObject({
    frames: 2, elapsedMs: 3000, calls: 5, triangles: 300, cpuMs: 6, recentGpuMs: null,
    assets: [{
      path: "models/tree.glb", screen: { calls: 2, triangles: 120 }, shadow: { calls: 1, triangles: 60 },
      secondary: { calls: 1, triangles: 60 }, peakInstances: 5, high: 0, low: 5,
    }],
  });
});

it("restores the renderer on interruption and never combines regions", () => {
  const { sample, gl, draw, begin, end, submit, camera } = setup();
  sample.start();
  begin(10);
  submit();
  begin(50); // previous frame was interrupted before end()
  expect(sample.recording).toBe(false);
  expect(gl.renderBufferDirect).toBe(draw);
  sample.start();
  begin(100);
  end();
  sample.begin(gl, camera, 4000, "neon", "high");
  expect(sample.report).toBeNull();
  expect(sample.recording).toBe(false);
  expect(gl.renderBufferDirect).toBe(draw);
});
