import * as T from "three";
import { fieldHeight } from "../../engine/meadow";
import { reach, type Hunt } from "../../engine/meadow-hunt";
import type { PlayerSim } from "../../engine/player";

function sign(parent: T.Group, width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  const material = new T.SpriteMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    depthTest: false,
  });
  const sprite = new T.Sprite(material);
  sprite.renderOrder = 8;
  sprite.visible = false;
  parent.add(sprite);
  function draw(text: string, color: string, life?: number) {
    ctx.clearRect(0, 0, width, height);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.font =
      life === undefined ? "900 74px Arial, sans-serif" : 'bold 33px "Apple SD Gothic Neo", sans-serif';
    const y = life === undefined ? height / 2 : 24;
    ctx.lineWidth = life === undefined ? 11 : 7;
    ctx.strokeStyle = "#213030";
    ctx.strokeText(text, width / 2, y);
    ctx.fillStyle = color;
    ctx.fillText(text, width / 2, y);
    if (life !== undefined) {
      ctx.fillStyle = "#2d3029";
      ctx.fillRect(19, 45, width - 38, 15);
      ctx.fillStyle = "#ff8063";
      ctx.fillRect(22, 48, (width - 44) * life, 9);
    }
    texture.needsUpdate = true;
  }
  return Object.assign(sprite, {
    draw,
    hp: -1,
    below: false,
    dispose() {
      texture.dispose();
      material.dispose();
    },
  });
}

// A filled fan, its cutting edge, and two finer echoes share the exact hit angle.
function slash(skill: boolean) {
  const range = skill ? reach.chord : reach.cut;
  const angle = skill ? reach.sector : 1.28;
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
      tint: { value: new T.Color(skill ? "#53ffe1" : "#ffc85a") },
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

export function buildEffects(parent: T.Group, english: boolean) {
  const labels: ReturnType<typeof sign>[] = [];
  const numbers = Array.from({ length: 12 }, () => ({
    sprite: sign(parent, 144, 104),
    age: 1,
    origin: new T.Vector3(),
    lane: 0,
    target: -2,
  }));
  const cut = slash(false),
    fan = slash(true);
  const arcs = [cut, fan];
  const shards = new T.InstancedMesh(new T.OctahedronGeometry(1), new T.MeshBasicMaterial(), 96);
  shards.frustumCulled = false;
  shards.count = 0;
  const transform = new T.Object3D();
  const color = new T.Color();
  parent.add(cut, fan, shards);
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
  const offset = new T.Vector3();
  const projected = new T.Vector3();
  const corners = new T.Vector3();
  const player = { left: 0, right: 0, bottom: 0, top: 0 };
  const panes = [player];
  /** Stack nearby labels in camera space, including when circling the group. */
  function arrangeLabels(camera: T.Camera, p: PlayerSim["pos"]) {
    // Reserve Kordi's silhouette before placing any text, even when facing the camera.
    projected.set(p.x, p.y + 1, p.z).applyMatrix4(camera.matrixWorldInverse);
    const distance = Math.max(0.1, -projected.z);
    player.left = (projected.x - 1) / distance;
    player.right = (projected.x + 1) / distance;
    player.bottom = (projected.y - 1.2) / distance;
    player.top = (projected.y + 1.2) / distance;
    let count = 1;
    // Resolve nameplates first so a damage pop never pushes a label around.
    for (let index = 0; index < labels.length + numbers.length; index++) {
      const label = index < labels.length ? labels[index] : numbers[index - labels.length].sprite;
      if (!label.visible) continue;
      projected.copy(label.position).applyMatrix4(camera.matrixWorldInverse);
      const depth = -projected.z;
      if (depth < 0.1) continue;
      corners.set(projected.x / depth, projected.y / depth, 0);
      const w = (label.scale.x * 0.43) / depth,
        height = (label.scale.y + 0.05) / depth;
      const left = corners.x - w,
        right = corners.x + w;
      let bottom = corners.y - height / 2;
      // If a foreground slime's name crosses Kordi, tuck it under that slime.
      // A small release margin keeps the sign from flipping on every idle bounce.
      const margin = label.below ? 0.3 / depth : 0;
      label.below =
        index < labels.length &&
        left < player.right + margin && right > player.left - margin &&
        corners.y < player.top - height + margin && bottom + height > player.bottom - margin;
      if (label.below) bottom -= 2.72 / depth;
      for (let i = 0; i < count; i++) {
        const other = panes[i];
        if (
          left >= other.right ||
          right <= other.left ||
          bottom >= other.top ||
          bottom + height <= other.bottom
        )
          continue;
        bottom = label.below ? other.bottom - height - 0.04 / depth : other.top;
        i = -1;
      }
      const rect = (panes[count] ??= { left, right, bottom, top: 0 });
      rect.left = left;
      rect.right = right;
      rect.bottom = bottom;
      rect.top = bottom + height;
      count++;
      const rise = (bottom + height / 2 - corners.y) * depth;
      if (Math.abs(rise) > 1e-5)
        label.position.addScaledVector(offset.set(0, 1, 0).applyQuaternion(camera.quaternion), rise);
    }
  }
  const up = new T.Vector3(0, 1, 0);
  const velocity = new T.Vector3();
  return {
    label() {
      const obj = sign(parent, 232, 64);
      obj.scale.set(2.36, 0.65, 1);
      labels.push(obj);
      return obj;
    },
    updateLabel(label: ReturnType<typeof sign>, x: number, y: number, z: number, hp: number) {
      label.position.set(x, y, z);
      if (label.hp === hp) return;
      label.hp = hp;
      label.draw(english ? "Lv.1 Slime" : "Lv.1 슬라임", "#fff9d6", hp);
    },
    step(h: Hunt, p: PlayerSim["pos"], dt: number, camera: T.Camera) {
      const swing = h.swing;
      for (const arc of arcs) {
        arc.visible = false;
        if (!swing || (swing.stage === 3) !== (arc === fan)) continue;
        const progress = (swing.age - swing.contact + 0.067) / (arc === fan ? 0.39 : 0.26);
        if (progress < 0 || progress >= 1) continue;
        arc.visible = true;
        arc.material.uniforms.progress.value = progress;
        arc.position.set(p.x, p.y + 1, p.z);
        arc.rotation.set(
          swing.stage === 2 ? 0.31 : 0.063,
          swing.yaw,
          [0.12, -0.27, 1.28, 0][swing.stage],
          "YXZ",
        );
        arc.scale.setScalar(0.81 + 0.19 * T.MathUtils.smoothstep(swing.age, 0, swing.contact));
      }
      if (dt)
        for (const event of h.hits) {
          const injury = event.source === "slime";
          const y = injury ? p.y + 1.2 : fieldHeight(event.x, event.z) + 0.74 + h.slimes[event.target].height;
          const prev = numbers.find((n) => n.age < 0.67 && n.target === event.target);
          const number = numbers.find((n) => n.age >= 0.7) ?? numbers[0];
          const lane = prev ? (prev.lane > 0 ? -1 : 1) : 0;
          number.lane = lane;
          number.target = event.target;
          number.age = 0;
          number.origin.set(event.x, y + (injury ? 1.25 : 1.97), event.z);
          const sprite = number.sprite;
          sprite.draw((injury ? "−" : "") + event.damage, injury ? "#ff856d" : "#fff2a1");
          sprite.visible = true;
          const death = !injury && event.fatal;
          for (let i = 0; i < (death ? 20 : 9); i++) {
            const b = bursts[cursor++ % bursts.length];
            const a = i * 2.4 + h.time;
            const power = 2.5 + 2 * Math.sin(i * 5.42);
            b.x = event.x;
            b.y = y;
            b.z = event.z;
            b.dx = Math.cos(a) * power;
            b.dz = Math.sin(a) * power;
            b.dy = 1.25 + (i % 5) * 0.87;
            b.age = 0;
            b.drop = death && i > 5;
          }
        }
      for (const n of numbers) {
        if (!n.sprite.visible) continue;
        n.age += dt;
        const t = n.age;
        n.sprite.visible = t < 0.7;
        offset.set(n.lane * 0.78, 0, 0).applyQuaternion(camera.quaternion);
        n.sprite.position.copy(n.origin).add(offset);
        n.sprite.position.y += 1.7 * t + 0.22 * Math.sin(t * 5);
        n.sprite.material.opacity = 1 - T.MathUtils.smoothstep(t, 0.4, 0.7);
        const size = 0.92 + 0.39 * Math.sin(Math.min(Math.PI, t * 20));
        n.sprite.scale.set(1.38 * size, size, 1);
      }
      arrangeLabels(camera, p);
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
      for (const l of labels) l.dispose();
      for (const n of numbers) n.sprite.dispose();
      for (const mesh of [cut, fan, shards]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      shards.dispose();
    },
  };
}
