import * as T from "three";
import { smooth } from "../../engine/meadow";
import { showInstances } from "./instances";

type Plant = { x: number; y: number; z: number; cos: number; sin: number; size: number; h: number; paint: T.Color };
export function plantings(heightAt: (x: number, z: number) => number) {
  const kinds = new Map<string, Plant[]>();
  const palette = new Map<string, T.Color>();
  function add(
    kind: string,
    x: number,
    z: number,
    size: number,
    angle: number,
    color = "#ffffff",
    y = heightAt(x, z) - 0.04,
    h = size,
  ) {
    const list = kinds.get(kind) ?? [];
    const paint = palette.get(color) ?? new T.Color(color);
    palette.set(color, paint);
    list.push({ x, y, z, size, cos: Math.cos(angle), sin: Math.sin(angle), h, paint });
    kinds.set(kind, list);
  }
  return { kinds, add };
}

/** Use the same wind, distance fade and view culling on both sides of the trail. */
export function buildPlantings(
  group: T.Group,
  kinds: Map<string, Plant[]>,
  shape: (kind: string) => T.BufferGeometry,
  matte: T.Material,
  time: { value: number },
) {
  const leaf = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  leaf.onBeforeCompile = (shader) => {
    shader.uniforms.meadowTime = time;
    shader.vertexShader =
      "uniform float meadowTime;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `
      #include <begin_vertex>
      vec2 patchOrigin=instanceMatrix[3].xz;
      float gust = sin(meadowTime*1.7+dot(patchOrigin,vec2(.91,.32)))+.44*sin(meadowTime*2.43+patchOrigin.y*.74);
      transformed.x+=max(position.y,0.)*.12*gust;
    `,
      );
  };
  const matrix = new T.Matrix4();
  // Pad bounds for camera turns and wind displacement between visibility updates.
  const frustum = new T.Frustum(),
    projection = new T.Matrix4(),
    sphere = new T.Sphere();
  function plantBounds(t: Plant) {
    sphere.center.set(t.x, t.y + 0.45, t.z);
    sphere.radius = 5 + 1.6 * t.size;
    return sphere;
  }
  const lastEye = new T.Vector3(Infinity, 0, 0),
    lastRotation = new T.Quaternion();
  let aspectScale = 0;
  const batches: T.InstancedMesh[] = [];
  const update: ((x: number, z: number) => void)[] = [];
  function batch(kind: string, items: Plant[], far: number, breeze: boolean) {
    const mesh = new T.InstancedMesh(shape(kind), breeze ? leaf : matte, items.length);
    mesh.name = kind;
    mesh.castShadow = far === Infinity;
    mesh.receiveShadow = true;
    const dynamic = far < Infinity;
    if (dynamic) {
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      // A fixed bound containing every padded plant also contains every subset
      // we submit. Three can skip rebuilding it from the matrices on each turn.
      mesh.boundingSphere = new T.Sphere();
      for (const t of items) mesh.boundingSphere.union(plantBounds(t));
    }
    const farSquared = far * far, fadeStart = (far - 5) ** 2;
    function fill(x: number, z: number) {
      let count = 0;
      for (const t of items) {
        const d = (t.x - x) ** 2 + (t.z - z) ** 2;
        if (d >= farSquared) continue;
        if (dynamic && !frustum.intersectsSphere(plantBounds(t))) continue;
        // Only the distance fade changes. Reuse the seeded rotation about Y.
        const fade = d > fadeStart ? smooth((far - Math.sqrt(d)) / 5) : 1;
        const size = t.size * fade;
        matrix.set(
          t.cos * size, 0, t.sin * size, t.x,
          0, t.h * fade, 0, t.y,
          -t.sin * size, 0, t.cos * size, t.z,
          0, 0, 0, 1,
        );
        mesh.setMatrixAt(count, matrix);
        mesh.setColorAt(count++, t.paint);
      }
      showInstances(mesh, count);
    }
    if (dynamic) update.push(fill);
    else fill(0, 0);
    batches.push(mesh);
    group.add(mesh);
  }
  for (const [kind, items] of kinds) {
    const breeze = ["Grass", "Daisy", "Poppy", "Sage", "Reeds"].includes(kind);
    const far = breeze ? 23 : kind === "Pebble" || kind === "Lily" ? 31 : Infinity;
    batch(kind, items, far, breeze);
  }
  let prevX = Infinity,
    prevZ = Infinity;
  return {
    group,
    tick(x: number, z: number, seconds: number, camera: T.Camera) {
      time.value = seconds;
      const scale = camera.projectionMatrix.elements[0];
      if (
        (x - prevX) ** 2 + (z - prevZ) ** 2 < 1.44 &&
        lastEye.distanceToSquared(camera.position) < 1.44 &&
        lastRotation.angleTo(camera.quaternion) < 0.048 &&
        aspectScale === scale
      )
        return;
      lastEye.copy(camera.position);
      lastRotation.copy(camera.quaternion);
      aspectScale = scale;
      camera.updateMatrixWorld();
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(projection);
      prevX = x;
      prevZ = z;
      for (const fill of update) fill(x, z);
    },
    dispose() {
      for (const mesh of batches) mesh.dispose();
      leaf.dispose();
    },
  };
}
