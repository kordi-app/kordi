import * as T from "three";
import {
  clearings,
  fieldHeight,
  landmarks,
  pathDistance,
  pond,
  randomStream,
  shore,
  smooth,
  windmill,
} from "../../engine/meadow";

function grassland() {
  // Keep the spacing tight along the walking routes and stretch the outer rings into distant hills.
  const cells = 192;
  const geometry = new T.PlaneGeometry(116, 116, cells, cells).rotateX(-Math.PI / 2);
  const p = geometry.getAttribute("position");
  const colors = new Float32Array(p.count * 3),
    shade = new T.Color();
  const fern = new T.Color("#659d51"),
    sun = new T.Color("#c4d969"),
    clover = new T.Color("#81b655");
  const sand = new T.Color("#dfb97a"),
    verge = new T.Color("#aba75c"),
    lake = new T.Color("#988e64"),
    peak = new T.Color("#608780");
  const stretch = (x: number) => x + Math.sign(x) * Math.max(Math.abs(x) - 44, 0) ** 2 * 0.38;
  const rand = randomStream(514);
  for (let i = 0; i < p.count; i++) {
    const x = stretch(p.getX(i)),
      z = stretch(p.getZ(i));
    const y = fieldHeight(x, z),
      d = shore(x, z),
      path = pathDistance(x, z);
    const heath = Math.max(Math.abs(x), Math.abs(z));
    const hill = smooth((heath - 43) / 36);
    const f =
      0.48 +
      0.21 * Math.sin(x * 0.36 + z * 0.18) +
      0.17 * Math.cos(z * 0.63 + Math.sin(x * 0.28)) +
      0.11 * Math.sin(z * 1.7 + x * 0.91);
    shade
      .copy(fern)
      .lerp(sun, f)
      .lerp(clover, 0.19 + 0.19 * Math.cos(x * 0.92 + z * 0.37));
    shade
      .lerp(verge, 1 - smooth((path + 0.56) / 1.32))
      .lerp(sand, 1 - smooth((path + 0.28 + rand() * 0.39) / 0.71));
    shade.lerp(lake, 1 - smooth((d + 0.016) * 4)).lerp(peak, hill);
    let light = 1;
    for (const t of landmarks) {
      const dx = x - t.x,
        dz = z - t.z;
      if (Math.abs(dx) > 5 || Math.abs(dz) > 5) continue;
      const r = t.kind === "Oak" || t.kind === "Bloom" ? 3.92 : t.radius + 1.38;
      light = Math.min(light, 0.51 + 0.49 * smooth((dx * dx + dz * dz) / (r * r)));
    }
    shade.multiplyScalar((0.92 + 0.14 * rand()) * light);
    shade.toArray(colors, 3 * i);
    p.setXYZ(
      i,
      x,
      y - 0.017 + hill * (4 + 6 * Math.sin(x * 0.09 + z * 0.12) + 3 * Math.sin(z * 0.2) + 2 * Math.sin(x * 0.24)),
      z,
    );
  }
  geometry.setAttribute("color", new T.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

type Plant = { x: number; y: number; z: number; angle: number; size: number; h: number; paint: T.Color };
function seedField() {
  const rand = randomStream(44183);
  const kinds = new Map<string, Plant[]>();
  function add(
    kind: string,
    x: number,
    z: number,
    size: number,
    angle: number,
    color = "#ffffff",
    y = fieldHeight(x, z) - 0.04,
    h = size,
  ) {
    const list = kinds.get(kind) ?? [];
    list.push({ x, y, z, size, angle, h, paint: new T.Color(color) });
    kinds.set(kind, list);
  }
  for (const { kind, x, z, size, angle } of landmarks) {
    add(kind, x, z, size, angle);
  }
  add("Chimes", 0, 35, 1, 0);
  add("Rooftop", -4.2, 45, 1.05, -0.16, "#fffef5", fieldHeight(-4.2, 45) - 0.94);
  add("Rooftop", 4.8, 48, 0.91, 0.23, "#ded0ff", fieldHeight(4.8, 48) - 1.13);
  for (let i = 0; i < 128; i++) {
    const a = i * 2.4,
      r = 49 + rand() * 13;
    add(i % 3 === 0 ? "Grove" : "Pine", r * Math.cos(a), r * Math.sin(a), 1 + rand() * 1.15, a, "#a8cbd6");
  }
  const greens = ["#f9ffdd", "#dbffcc", "#bdee9d", "#d1edb4"];
  for (let i = 0; i < 14200; i++) {
    const x = 84 * rand() - 42,
      z = 84 * rand() - 42,
      d = shore(x, z),
      path = pathDistance(x, z);
    if (d < 0.038 || path < -0.06) continue;
    const short = clearings.some((c) => (x - c.x) ** 2 + (z - c.z) ** 2 < c.r * c.r);
    const patch = 0.5 + 0.29 * Math.cos(x * 0.61 + z * 0.73) + 0.21 * Math.sin(z * 1.74 - x * 0.28);
    if (patch + rand() < 0.6) continue;
    const size = (0.71 + rand() * 0.72) * (short ? 0.46 : 1) * (0.68 + patch * 0.63);
    add("Grass", x, z, size, rand() * 6.28, greens[i % 4]);
    if (!short && path > 0.33 && rand() < 0.024 && Math.abs(x) > 8)
      add("Briar", x, z, 0.46 + rand() * 0.52, rand() * 6.28);
  }
  // Drifts of one species follow the hill instead of evenly spaced individual flowers.
  for (let i = 0; i < 430; i++) {
    const cx = rand() * 72 - 36,
      cz = rand() * 72 - 36;
    const kind = ["Daisy", "Sage", "Poppy", "Daisy"][i % 4];
    for (let j = 0; j < 9; j++) {
      const x = cx + rand() * 3.7 - 1.85,
        z = cz + rand() * 2.4 - 1.2;
      if (
        pathDistance(x, z) < 0 ||
        shore(x, z) < 0.06 ||
        clearings.some((c) => Math.hypot(x - c.x, z - c.z) < c.r - 1)
      )
        continue;
      add(kind, x, z, 0.53 + rand() * 0.48, rand() * 6.28);
    }
  }
  for (let i = 0; i < 305; i++) {
    const x = pond.x + (rand() - 0.5) * 20,
      z = pond.z + (rand() - 0.5) * 15;
    const d = shore(x, z);
    if (d < -0.09 && d > -0.55 && rand() < 0.52)
      add("Lily", x, z, 0.52 + rand() * 0.71, rand() * 6, undefined, pond.level + 0.017);
    if (Math.abs(d) < 0.08) add("Reeds", x, z, 0.76 + rand() * 0.63, rand() * 6);
  }
  for (let i = 0; i < 95; i++) {
    const a = i * 0.066,
      r = 1.06 + rand() * 0.15,
      z = pond.z + r * pond.depth * Math.sin(a);
    add(
      i % 3 ? "Pebble" : "Moss",
      pond.x + r * pond.width * Math.cos(a) + 1.1 * Math.sin((z - pond.z) * 0.56),
      z,
      0.23 + rand() * 0.43,
      a,
    );
  }
  for (let i = 0; i < 3100; i++) {
    const x = rand() * 59 - 30,
      z = rand() * 66 - 29;
    const path = pathDistance(x, z);
    if (path > -0.08 || path < -0.89) continue;
    add("Pebble", x, z, 0.095 + rand() * 0.216, rand() * 6, "#ffe4c3", fieldHeight(x, z), 0.066);
  }
  return kinds;
}

function lakeSurface(time: { value: number }) {
  const lake = new T.Mesh(
    new T.PlaneGeometry(23, 16),
    new T.ShaderMaterial({
      uniforms: { time },
      vertexShader: `
      varying vec2 p;
      void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
      fragmentShader: `
      varying vec2 p;
      uniform float time;
      void main(){
        vec2 q=p+vec2(1.1*sin(p.y*.56),0.);
        float d=length(q/vec2(8.1,6.2));
        float u=sin(p.y*11.+.86*sin(3.*p.x+time*1.3)+time*1.7);
        float v=sin(.8*p.x+sin(p.y*4.-time)+time*.65);
        float ripple=.5+.5*sin(51.*d+time*2.4+v*.58);
        vec3 deep=vec3(.018,.24,.31);
        vec3 water=mix(deep,vec3(.16,.65,.55),smoothstep(.14,1.,d+.043*u*v));
        water+=vec3(.044,.072,.062)*(v+.52*u);
        water+=vec3(.56,.67,.56)*(smoothstep(.89,.99,u*v)*.81+smoothstep(.8,1.,d)*ripple*.79);
        gl_FragColor=vec4(water,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  );
  lake.name = "Lily pond";
  lake.rotation.x = -Math.PI / 2;
  lake.position.set(pond.x, pond.level, pond.z);
  return lake;
}

export function buildMeadow(source: T.Group) {
  const group = new T.Group();
  group.name = "Windflower Meadow";
  const time = { value: 0 };
  const matte = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: T.DoubleSide });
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
  const floor = new T.Mesh(grassland(), matte);
  floor.name = "Rolling hills";
  floor.receiveShadow = true;
  const water = lakeSurface(time);
  group.add(floor, water);
  const shape = (kind: string) => {
    const mesh = source.getObjectByName(kind);
    if (!(mesh instanceof T.Mesh)) throw new Error("Missing meadow model " + kind);
    return mesh.geometry;
  };
  const wheel = new T.Mesh(shape("Sails"), matte);
  wheel.name = "Sails";
  wheel.position.set(windmill.x, fieldHeight(windmill.x, windmill.z) + 7.61, windmill.z + 2.97);
  wheel.castShadow = true;
  group.add(wheel);
  const tmp = new T.Object3D();
  // Pad bounds for camera turns, wind displacement and tall trees casting shadows off screen.
  const frustum = new T.Frustum(),
    projection = new T.Matrix4(),
    sphere = new T.Sphere();
  const lastEye = new T.Vector3(Infinity, 0, 0),
    lastRotation = new T.Quaternion();
  let aspectScale = 0;
  const batches: T.InstancedMesh[] = [];
  const update: ((x: number, z: number) => void)[] = [];
  function batch(kind: string, items: Plant[], near: number, far: number, cast: boolean, breeze = false) {
    const mesh = new T.InstancedMesh(shape(kind), breeze ? leaf : matte, items.length);
    mesh.name = kind;
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    const dynamic = near > 0 || far < Infinity;
    const tall = ["Grove", "Pine", "Oak", "Fir"].includes(kind);
    function fill(x: number, z: number) {
      let count = 0;
      for (const t of items) {
        const d = (t.x - x) ** 2 + (t.z - z) ** 2;
        if (d < near * near || d >= far * far) continue;
        if (dynamic) {
          sphere.center.set(t.x, t.y + (tall ? 4 * t.size : 0.45), t.z);
          sphere.radius = tall ? 11 + 7 * t.size : 5 + 1.6 * t.size;
          if (!frustum.intersectsSphere(sphere)) continue;
        }
        tmp.position.set(t.x, t.y, t.z);
        tmp.rotation.y = t.angle;
        const fade = !cast && far < 34 && d > (far - 5) ** 2 ? smooth((far - Math.sqrt(d)) / 5) : 1;
        tmp.scale.set(t.size * fade, t.h * fade, t.size * fade);
        tmp.updateMatrix();
        mesh.setMatrixAt(count, tmp.matrix);
        mesh.setColorAt(count++, t.paint);
      }
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.boundingSphere = null;
    }
    if (dynamic) update.push(fill);
    else fill(0, 0);
    batches.push(mesh);
    group.add(mesh);
  }
  for (const [kind, items] of seedField()) {
    const tree = kind === "Oak" || kind === "Fir";
    const breeze = ["Grass", "Daisy", "Poppy", "Sage", "Reeds"].includes(kind);
    const near = tree
      ? 22
      : breeze
        ? 23
        : kind === "Pebble" || kind === "Briar" || kind === "Lily"
          ? 31
          : kind === "Pine" || kind === "Grove"
            ? 76
            : Infinity;
    batch(kind, items, 0, near, !breeze && !["Pine", "Grove", "Lily", "Pebble"].includes(kind), breeze);
    if (tree) batch(kind === "Oak" ? "Grove" : "Pine", items, near, 74, false);
  }
  let prevX = Infinity,
    prevZ = Infinity;
  return {
    group,
    tick(x: number, z: number, seconds: number, camera: T.Camera) {
      wheel.rotation.z = 0.58 - seconds * 0.19;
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
      floor.geometry.dispose();
      water.geometry.dispose();
      water.material.dispose();
      matte.dispose();
      leaf.dispose();
    },
  };
}
