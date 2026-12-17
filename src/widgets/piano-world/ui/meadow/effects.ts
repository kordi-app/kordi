import * as T from "three";
import { fieldHeight } from "../../engine/meadow";
import { reach, type Hunt } from "../../engine/meadow-hunt";
import type { PlayerSim } from "../../engine/player";

// A filled fan, its cutting edge, and two finer echoes share the exact hit angle.
function chordFan() {
  const { chord: range, sector: angle } = reach;
  const geometry = new T.RingGeometry(0.58, range, 56, 6, -Math.PI / 2 - angle, angle * 2).rotateX(
    -Math.PI / 2,
  );
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: {
      progress: { value: 0 },
      radius: { value: range },
      tint: { value: new T.Color("#53ffe1") },
    },
    vertexShader: `varying vec2 blade;
      void main() {
        blade = position.xz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `varying vec2 blade;
      uniform float progress, radius;
      uniform vec3 tint;
      void main() {
        float r=length(blade)/radius;
        float a=atan(blade.x,blade.y);
        float edge=1.-smoothstep(.012,.048,1.-r);
        float strings=pow(max(0.,cos(77.*(r+.017*sin(a*8.+progress*11.)))),12.)*smoothstep(.55,.88,r);
        float light=clamp(edge+.66*strings,0.,1.);
        float alpha=(.38*r*r+.8*light)*(1.-smoothstep(.24,1.,progress));
        gl_FragColor=vec4(mix(tint,vec3(1.,1.,.89),light),alpha);
        #include <colorspace_fragment>
      }`,
  });
  return new T.Mesh(geometry, material);
}

export function buildEffects(parent: T.Group) {
  const fan = chordFan();
  fan.visible = false;
  const shards = new T.InstancedMesh(new T.OctahedronGeometry(1), new T.MeshBasicMaterial(), 96);
  shards.frustumCulled = false;
  shards.count = 0;
  const transform = new T.Object3D();
  const color = new T.Color();
  parent.add(fan, shards);
  let cursor = 0;
  const bursts = Array.from({ length: 96 }, () => ({
    x: 0,
    y: 0,
    z: 0,
    dx: 0,
    dz: 0,
    dy: 0,
    age: 1,
    drop: false,
  }));
  const up = new T.Vector3(0, 1, 0);
  const velocity = new T.Vector3();
  return {
    step(h: Hunt, p: PlayerSim["pos"], dt: number) {
      const swing = h.swing;
      fan.visible = false;
      if (swing?.stage === 3) {
        const progress = (swing.age - swing.contact + 0.067) / 0.39;
        fan.visible = progress >= 0 && progress < 1;
        fan.material.uniforms.progress.value = progress;
        fan.position.set(p.x, p.y + 1, p.z);
        fan.rotation.set(0.063, swing.yaw, 0, "YXZ");
        fan.scale.setScalar(0.81 + 0.19 * T.MathUtils.smoothstep(swing.age, 0, swing.contact));
      }
      if (dt)
        for (const event of h.hits) {
          const injury = event.source === "slime";
          const y = injury ? p.y + 1.2 : fieldHeight(event.x, event.z) + 0.74 + h.slimes[event.target].height;
          const death = !injury && event.fatal;
          // A slime leaves a short splash in the direction Kordi was pushed.
          const bearing = injury ? Math.atan2(h.knockback.z, h.knockback.x) : 0;
          for (let i = 0; i < (death ? 20 : injury ? 6 : 9); i++) {
            const b = bursts[cursor++ % bursts.length];
            const a = injury ? bearing + (i - 2.5) * 0.34 : i * 2.4 + h.time;
            const power = 2.5 + 2 * Math.sin(i * 5.42);
            b.x = event.x;
            b.y = y;
            b.z = event.z;
            b.dx = Math.cos(a) * power;
            b.dz = Math.sin(a) * power;
            b.dy = 1.25 + (i % 5) * 0.87;
            b.age = 0;
            b.drop = injury || (death && i > 5);
          }
        }
      let count = 0;
      for (const b of bursts) {
        const t = (b.age += dt);
        const life = b.drop ? 0.47 : 0.23;
        if (t >= life) continue;
        transform.position.set(b.x + b.dx * t, b.y + t * (b.dy - 10 * t), b.z + b.dz * t);
        transform.quaternion.setFromUnitVectors(up, velocity.set(b.dx, b.dy - 20 * t, b.dz).normalize());
        const size = (1 - t / life) * (b.drop ? 0.143 : 0.055);
        transform.scale.set(size, size * (b.drop ? 1.22 : 4.1), size);
        transform.updateMatrix();
        shards.setMatrixAt(count, transform.matrix);
        shards.setColorAt(count++, color.set(b.drop ? "#68ffda" : count % 2 ? "#fffde2" : "#ffb132"));
      }
      shards.count = count;
      shards.visible = count > 0;
      if (count) {
        shards.instanceMatrix.needsUpdate = true;
        if (shards.instanceColor) shards.instanceColor.needsUpdate = true;
      }
    },
    dispose() {
      for (const mesh of [fan, shards]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      shards.dispose();
    },
  };
}
