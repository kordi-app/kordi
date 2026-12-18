import { useFrame } from "@react-three/fiber";
import * as T from "three";
import { useBuilt } from "../island/shared";
import { showInstances } from "./instances";
import type { WaterShot } from "./water-shot";

function buildJet() {
  const mesh = new T.InstancedMesh(
    new T.SphereGeometry(1, 10, 7),
    new T.MeshBasicMaterial({ toneMapped: false }),
    64,
  );
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const bead = new T.Object3D();
  const axis = new T.Vector3(0, 0, 1);
  const delta = new T.Vector3(), tangent = new T.Vector3();
  const aqua = new T.Color("#40c7fb"), foam = new T.Color("#e4ffff"), spray = new T.Color("#86f6ff");
  showInstances(mesh, 0);
  return {
    mesh,
    step({ mouth, target, age, lift, reduced }: WaterShot) {
      if (age < -.12 || age >= .15) {
        if (mesh.count) showInstances(mesh, 0);
        return;
      }
      const head = Math.min(1, 1 + age / .12);
      const tail = Math.max(0, age / .15);
      const span = head - tail;
      delta.subVectors(target, mouth);
      const length = delta.length();
      const segments = Math.min(24, Math.max(2, Math.ceil(length * span * 5)));
      const width = (reduced ? .066 : .106) * Math.min(1, span * 5);
      let n = 0;
      function draw(radius: number, halfLength: number, color: T.Color) {
        bead.scale.set(radius, radius, halfLength);
        bead.updateMatrix();
        mesh.setMatrixAt(n, bead.matrix);
        mesh.setColorAt(n++, color);
      }
      for (let i = 0; i <= segments; i++) {
        const u = i / segments, t = tail + span * u;
        const phase = 18 * t - age * 39;
        const radius = width * (.6 + .37 * u + .1 * Math.sin(phase));
        const extent = radius + length * span / segments * .58;
        bead.position.copy(mouth).addScaledVector(delta, t);
        bead.position.y += 4 * lift * t * (1 - t);
        tangent.copy(delta);
        tangent.y += 4 * lift * (1 - 2 * t);
        bead.quaternion.setFromUnitVectors(axis, tangent.normalize());
        draw(radius, extent, aqua);
        // A white crest winds around the flow. Loose beads break off beside it.
        bead.position.y += radius * .74;
        bead.position.x += Math.sin(phase) * radius * .42;
        draw(radius * .45, extent * .91, i % 4 ? spray : foam);
        if (!reduced && i % 2 === 0) {
          bead.position.x += Math.cos(phase) * .17;
          bead.position.y += Math.sin(phase) * .19;
          bead.position.z += Math.sin(phase * .6) * .15;
          draw(radius * .32, radius * .68, foam);
        }
      }
      showInstances(mesh, n);
    },
    dispose() {
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.dispose();
    },
  };
}

export function WaterJet({ shot }: { shot: WaterShot }) {
  const jet = useBuilt(buildJet);
  useFrame(() => jet.step(shot));
  return <primitive object={jet.mesh} />;
}
