import * as T from "three";
import { reach, type Hunt } from "../../engine/meadow-hunt";
import type { PlayerSim } from "../../engine/player";
import { showInstances } from "./instances";

// The skill releases a curved wave from the edge. Sweep it across the
// sector in the same direction as the sword instead of filling the floor.
function chordWave() {
  const geometry = new T.PlaneGeometry(1, 1, 64, 1);
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: {
      progress: { value: 0 },
      sector: { value: reach.sector },
      radius: { value: reach.chord },
    },
    vertexShader: `varying vec2 wave;
      uniform float progress, radius, sector;
      void main() {
        wave = uv;
        float theta = (1. - 2. * uv.x) * sector;
        float arch = sin(3.141593 * uv.x);
        float d = radius * mix(.59, 1., 1. - pow(1. - progress, 3.));
        d -= (1. - uv.y) * (1.42 * arch + .05);
        vec3 p = vec3(sin(theta)*d, .48*sin(theta)+.22*arch*(uv.y-.5), cos(theta)*d);
        gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `varying vec2 wave;
      uniform float progress;
      void main() {
        float x = wave.x;
        float age = progress - .31 * x;
        float fade = smoothstep(.0,.10,age) * (1. - smoothstep(.21,.67,age));
        fade *= smoothstep(0.,.12,min(x,1.-x));
        float y = wave.y;
        float core = 1. - smoothstep(.02, .115, abs(y-.88));
        float echo = 1. - smoothstep(.0,.038,abs(y-.26-.46*age));
        float dust = pow(y,1.7) * (1. - smoothstep(.79,1.,y));
        vec3 colour = mix(vec3(.01,.42,.55),vec3(.0,1.,.61),y);
        gl_FragColor=vec4(mix(colour, vec3(1.),core), fade * min(1.,core + dust + .59*echo));
        #include <colorspace_fragment>
      }`,
  });
  const wave = new T.Mesh(geometry, material);
  wave.frustumCulled = false;
  return wave;
}

export function buildEffects(parent: T.Group) {
  const wave = chordWave();
  wave.visible = false;
  let released: Hunt["swing"] = null;
  const shards = new T.InstancedMesh(new T.OctahedronGeometry(1), new T.MeshBasicMaterial(), 96);
  shards.frustumCulled = false;
  shards.instanceMatrix.setUsage(T.DynamicDrawUsage);
  showInstances(shards, 0);
  const transform = new T.Object3D();
  const spray = new T.Color("#82eaff");
  const mint = new T.Color("#68ffda"), ivory = new T.Color("#fffde2"), gold = new T.Color("#ffca72");
  parent.add(wave, shards);
  let cursor = 0;
  const bursts = Array.from({ length: shards.instanceMatrix.count }, () => ({
    x: 0,
    y: 0,
    z: 0,
    dx: 0,
    dz: 0,
    dy: 0,
    age: 1,
    wool: false,
    water: false,
    drop: false,
    glint: false,
  }));
  const up = new T.Vector3(0, 1, 0);
  const velocity = new T.Vector3();
  return {
    step(h: Hunt, p: PlayerSim["pos"], dt: number) {
      const swing = h.swing;
      wave.visible = false;
      if (swing?.stage === 3) {
        const progress = (swing.age - swing.contact + 0.043) / 0.32;
        wave.visible = progress >= 0 && progress < 1;
        wave.material.uniforms.progress.value = progress;
        if (wave.visible && released !== swing) {
          wave.position.set(p.x, p.y + .94, p.z);
          wave.rotation.y = swing.yaw;
          released = swing;
        }
      }
      if (!dt || (!shards.count && !h.hits.length)) return;
      for (const event of h.hits) {
        const injury = event.target < 0;
        const y = injury ? p.y + 1.2 : h.heightAt(event.x, event.z) + 0.74 + h.monsters[event.target].height;
        const death = !injury && event.fatal;
        const wool = death && h.monsters[event.target].species === "bell-lamb";
        // A hit leaves a short splash in the direction Kordi was pushed.
        const bearing = injury ? Math.atan2(h.knockback.z, h.knockback.x) : 0;
        const heading = Math.atan2(event.x - p.x, event.z - p.z);
        const sin = Math.sin(heading), cos = Math.cos(heading);
        const water = event.source === "pet";
        const tilt = [.41, .73, 1.25, .15][h.impact?.stage ?? 0];
        for (let i = 0; i < (death ? 21 : injury ? 6 : 10); i++) {
          const b = bursts[cursor++ % bursts.length];
          const a = injury ? bearing + (i - 2.5) * 0.34 : i * 2.4 + h.time;
          const power = 2.5 + 2 * Math.sin(i * 5.42);
          // Give the cut a white hot centre at the near surface of the
          // jelly, with two tapered facets aligned to the passing edge.
          b.wool = wool;
          b.water = water;
          b.glint = !water && !injury && i < 2;
          const near = water || injury || (death && i > 5) ? 0 : .72;
          b.x = event.x - near * sin;
          b.y = y;
          b.z = event.z - near * cos;
          b.age = 0;
          b.drop = water || injury || (death && i > 5);
          if (b.glint) {
            const angle = tilt + i * Math.PI / 2;
            const length = i === 0 ? .83 : .38;
            b.dx = length * Math.cos(angle) * cos;
            b.dy = length * Math.sin(angle);
            b.dz = -length * Math.cos(angle) * sin;
            continue;
          }
          b.dx = Math.cos(a) * power;
          b.dz = Math.sin(a) * power;
          b.dy = 1.25 + (i % 5) * 0.87;
        }
      }
      let count = 0;
      for (const b of bursts) {
        const t = (b.age += dt);
        const life = b.glint ? .14 : b.water ? .28 : b.drop ? .47 : .23;
        if (t >= life) continue;
        const travel = b.glint ? 0 : t;
        transform.position.set(b.x + b.dx * travel, b.y + travel * (b.dy - 10 * travel), b.z + b.dz * travel);
        velocity.set(b.dx, b.dy - 20 * travel, b.dz);
        const fade = 1 - t / life;
        const size = fade * (b.glint ? .106 : b.drop ? .124 : .043);
        const length = b.glint ? velocity.length() * fade : size * (b.drop ? 1.38 : 4.5);
        transform.quaternion.setFromUnitVectors(up, velocity.normalize());
        transform.scale.set(size, length, size);
        transform.updateMatrix();
        shards.setMatrixAt(count, transform.matrix);
        shards.setColorAt(count, b.wool ? (count % 3 ? gold : ivory) : b.water ? spray : b.drop ? mint : b.glint || count % 2 === 0 ? ivory : gold);
        count++;
      }
      showInstances(shards, count);
    },
    dispose() {
      for (const mesh of [wave, shards]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      shards.dispose();
    },
  };
}
