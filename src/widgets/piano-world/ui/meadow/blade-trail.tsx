import { useFrame } from "@react-three/fiber";
import type { RefObject } from "react";
import * as T from "three";
import type { Swing } from "../../engine/meadow-hunt";
import { useBuilt } from "../island/shared";
import type { Session } from "./session";
import { cuts } from "./sword-motion";

// One short ribbon per swing. Sampling on a fixed grid keeps the arc smooth
// at low frame rates and bounds the vertex count on high refresh displays.
const hz = 144;
const segments = Math.ceil(Math.max(...cuts.map(({ lead, follow }) => lead + follow)) * hz);
const lifetime = 0.105;

function buildTrail() {
  const geometry = new T.BufferGeometry();
  const positions = new T.BufferAttribute(new Float32Array((segments + 1) * 6), 3).setUsage(T.DynamicDrawUsage);
  const uv = new T.BufferAttribute(new Float32Array((segments + 1) * 4), 2);
  const indices: number[] = [];
  for (let i = 0; i <= segments; i++) {
    const v = i * 2;
    uv.setXY(v, 0, i / hz);
    uv.setXY(v + 1, 1, i / hz);
    if (i) indices.push(v - 2, v - 1, v, v, v - 1, v + 1);
  }
  geometry.setAttribute("position", positions);
  geometry.setAttribute("uv", uv);
  geometry.setIndex(indices);
  const material = new T.ShaderMaterial({
    transparent: true,
    side: T.DoubleSide,
    depthWrite: false,
    uniforms: {
      time: { value: 0 },
      life: { value: lifetime },
      tint: { value: new T.Color() },
    },
    // The positions are in world space. Turning or stepping during recovery
    // must not drag the entire ribbon with the hand.
    vertexShader: `varying vec2 ribbon;
      void main() {
        ribbon = uv;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `varying vec2 ribbon;
      uniform float time, life;
      uniform vec3 tint;
      void main() {
        float tail = clamp((time - ribbon.y) / life, 0., 1.);
        float fade = 1. - smoothstep(.03, 1., tail);
        float r = ribbon.x;
        float edge = smoothstep(.91 + .04 * tail, .969, r) * (1. - smoothstep(.976, 1., r));
        float glint = 1. - smoothstep(.0, .019, abs(r - .8 - .13 * tail));
        float veil = smoothstep(.14 + .6 * tail, .97, r) * (1. - smoothstep(.92, 1., r));
        float alpha = (.29 * veil + .76 * edge + .20 * glint) * fade;
        gl_FragColor = vec4(mix(tint, vec3(1., 1., .92), edge), alpha);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 2;

  const pivot = new T.Vector3(), axis = new T.Vector3();
  const lastPivot = new T.Vector3(), lastAxis = new T.Vector3();
  const point = new T.Vector3(), direction = new T.Vector3();
  let previous: Swing | null = null;
  let last = 0;
  return {
    mesh,
    step(blade: T.Mesh, swing: Swing | null) {
      if (!swing || swing.age - swing.contact > cuts[swing.stage].follow + lifetime) {
        mesh.visible = false;
        previous = null;
        return;
      }

      const { lead, follow } = cuts[swing.stage];
      const end = lead + follow;
      const time = swing.age - swing.contact + lead;
      material.uniforms.time.value = time;
      if (swing === previous && (last >= end || time === last)) return;
      blade.updateWorldMatrix(true, false);
      pivot.setFromMatrixPosition(blade.matrixWorld);
      axis.setFromMatrixColumn(blade.matrixWorld, 1);
      // Start a fresh strip on a new strike or a discontinuity such as a warp.
      if (swing !== previous || time < last || pivot.distanceToSquared(lastPivot) > 4) {
        previous = swing;
        material.uniforms.tint.value.set(swing.stage === 3 ? "#53ffe1" : "#ffbf55");
        mesh.visible = false;
      } else if (time > 0) {
        // Recompute the most recent partial interval so the leading edge
        // stays attached to the tip. Interpolating directions preserves reach.
        const count = Math.ceil(Math.min(time, end) * hz);
        const scale = axis.length();
        for (let i = Math.max(0, Math.ceil(last * hz)); i <= count; i++) {
          const t = (Math.min(i / hz, time, end) - last) / (time - last);
          direction.lerpVectors(lastAxis, axis, t).setLength(scale);
          point.lerpVectors(lastPivot, pivot, t).addScaledVector(direction, 0.36);
          positions.setXYZ(i * 2, point.x, point.y, point.z);
          point.addScaledVector(direction, 2.08 - 0.36);
          positions.setXYZ(i * 2 + 1, point.x, point.y, point.z);
        }
        positions.needsUpdate = true;
        const first = Math.max(0, Math.floor((time - lifetime) * hz));
        geometry.setDrawRange(first * 6, (count - first) * 6);
        mesh.visible = true;
      }
      lastPivot.copy(pivot);
      lastAxis.copy(axis);
      // If the first frame lands inside the cut, populate sample zero on the next step.
      last = mesh.visible ? time : Math.min(time, 0);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

export function BladeTrail({ blade, session }: { blade: RefObject<T.Mesh | null>; session: Session }) {
  const trail = useBuilt(buildTrail);
  useFrame(() => {
    if (blade.current && session.active && !document.hidden) trail.step(blade.current, session.fight.swing);
  });
  return <primitive object={trail.mesh} />;
}
