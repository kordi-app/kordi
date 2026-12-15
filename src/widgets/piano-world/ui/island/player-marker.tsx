import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { debugSeam } from "../../lib/debug-seam";
import { useBuilt } from "./shared";

const CHECK_INTERVAL = 1 / 20;

/** Only mark a hidden player when the foreground covers the head and torso together. */
export function PlayerMarker({ player }: { player: THREE.Vector3 }) {
  const marker = useRef<THREE.Group>(null);
  const probe = useRef<THREE.Mesh>(null);
  const sprite = useRef<THREE.Sprite>(null);
  const renderer = useThree((s) => s.gl);
  const mainCamera = useThree((s) => s.camera);
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const query = useRef<WebGLQuery | null>(null);
  const pending = useRef(false);
  const nextCheck = useRef(0);
  useEffect(() => {
    function reset() {
      query.current = gl.createQuery();
      pending.current = false;
      nextCheck.current = 0;
      if (sprite.current) sprite.current.visible = false;
    }
    reset();
    renderer.domElement.addEventListener("webglcontextrestored", reset);
    return () => {
      renderer.domElement.removeEventListener("webglcontextrestored", reset);
      gl.deleteQuery(query.current);
      query.current = null;
    };
  }, [gl, renderer]);
  const face = useBuilt(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext("2d")!;
    ctx.beginPath();
    ctx.roundRect(10, 6, 44, 52, 22);
    ctx.fillStyle = "#f6f1e7";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#50483e";
    ctx.stroke();
    ctx.fillStyle = "#443e38";
    for (const x of [24, 40]) {
      ctx.beginPath();
      ctx.ellipse(x, 32, 2.7, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
  });
  useFrame(({ camera, clock }) => {
    if (!marker.current || !probe.current || !sprite.current) return;
    const p = marker.current.position;
    // Move the camera-facing test plane ahead of Kordi so clothing and gestures cannot hide it.
    p.set(player.x, player.y + 1.16, player.z);
    // At very close range the probe would sit behind the near plane and
    // report a hidden player even when the whole face is visible.
    const distance = p.distanceTo(camera.position);
    const close = distance <= 1.48 + camera.near;
    if (!close) p.lerp(camera.position, 1.48 / distance);
    marker.current.quaternion.copy(camera.quaternion);

    const q = query.current;
    if (!q) return;
    // Poll a previous frame without stalling the GPU. Even one visible sample of the
    // central silhouette keeps the face off a nearby character or narrow post.
    if (pending.current && gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) {
      sprite.current.visible = !gl.getQueryParameter(q, gl.QUERY_RESULT);
      pending.current = false;
    }
    const now = clock.elapsedTime;
    if (close) sprite.current.visible = false;
    if (debugSeam) debugSeam.markerVisible = sprite.current.visible;
    probe.current.visible = !close && !pending.current && (sprite.current.visible || now >= nextCheck.current);
    if (probe.current.visible) nextCheck.current = now + CHECK_INTERVAL;
  });
  return (
    <group ref={marker}>
      <mesh
        ref={probe}
        visible={false}
        scale={[0.55, 0.86, 1]}
        renderOrder={4}
        onBeforeRender={(_, __, camera) => {
          if (camera === mainCamera && query.current) gl.beginQuery(gl.ANY_SAMPLES_PASSED, query.current);
        }}
        onAfterRender={(_, __, camera) => {
          if (camera !== mainCamera || !query.current) return;
          gl.endQuery(gl.ANY_SAMPLES_PASSED);
          pending.current = true;
          if (probe.current) probe.current.visible = false;
        }}
      >
        <circleGeometry args={[1, 20]} />
        <meshBasicMaterial transparent colorWrite={false} depthWrite={false} />
      </mesh>
      <sprite ref={sprite} visible={false} scale={[0.67, 0.67, 1]} renderOrder={5}>
        <spriteMaterial map={face} transparent opacity={0.86} depthFunc={THREE.GreaterDepth}
          depthWrite={false} fog={false} toneMapped={false} />
      </sprite>
    </group>
  );
}
