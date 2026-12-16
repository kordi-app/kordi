"use client";

import { useEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { catchPose, placeCatch, REEL_TUGS, rodPose, type FishingMotion } from "../model/fishing-motion";

type P = [number, number, number];
const tip: P = [0.042, 1.53, 0.13];
function assemble(
  create: (
    beam: (a: P, b: P, w: number, v: number, c: string) => void,
    oval: (at: P, scale: P, c: string) => void,
  ) => void,
) {
  const pieces: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, c: string) => {
    const col = new THREE.Color(c),
      rgb = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < g.attributes.position.count; i++) col.toArray(rgb, 3 * i);
    g.setAttribute("color", new THREE.BufferAttribute(rgb, 3));
    pieces.push(g);
  };
  create(
    (a, b, w, v, c) => {
      const start = new THREE.Vector3(...a),
        end = new THREE.Vector3(...b),
        axis = end.clone().sub(start);
      const g = new THREE.CylinderGeometry(v, w, axis.length(), 7).applyQuaternion(
        new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize()),
      );
      start.lerp(end, 0.5);
      add(g.translate(start.x, start.y, start.z), c);
    },
    (at, scale, c) => add(new THREE.SphereGeometry(1, 12, 8).scale(...scale).translate(...at), c),
  );
  const shape = mergeGeometries(pieces);
  pieces.forEach((g) => g.dispose());
  return shape;
}
const blank = assemble((beam, oval) => {
  beam([0, -0.25, 0], [0, 0.18, 0], 0.037, 0.032, "#bb8654");
  beam([0, -0.26, 0], [0, -0.234, 0], 0.04, 0.039, "#364d50");
  for (const y of [-0.13, -0.09, 0.046, 0.075]) beam([0, y, 0], [0, y + 0.012, 0], 0.038, 0.038, "#e4c28d");
  const shaft: P[] = [[0, 0.14, 0], [0.012, 0.67, 0.015], [0.027, 1.16, 0.055], tip];
  for (let i = 1; i < shaft.length; i++) {
    beam(shaft[i - 1], shaft[i], 0.025 - (i - 1) * 0.006, 0.019 - (i - 1) * 0.006, i === 3 ? "#d9b474" : "#346c71");
  }
  for (const [y, z] of [
    [0.37, 0.008],
    [0.78, 0.021],
    [1.19, 0.057],
    [1.46, 0.11],
  ]) {
    const x = 0.028 * y;
    beam([x, y, z], [x, y + 0.026, z + 0.002], 0.022, 0.022, "#edbc6d");
    oval([x, y + 0.009, z + 0.018], [0.016, 0.012, 0.022], "#a9b9b2");
  }
  beam([0, -0.035, 0], [-0.04, -0.066, -0.021], 0.017, 0.017, "#b4bdae");
  oval([-0.064, -0.065, -0.024], [0.056, 0.061, 0.04], "#406879");
  oval([-0.083, -0.059, -0.023], [0.038, 0.044, 0.038], "#dfb56b");
  beam([-0.095, -0.059, -0.023], [-0.122, -0.112, -0.028], 0.009, 0.009, "#9daeb2");
  oval([-0.127, -0.115, -0.028], [0.019, 0.013, 0.015], "#364955");
});
// Bake a single flex target. Each rod owns its influence, so nearby players
// can pull independently without rebuilding geometry during a frame.
const tipDrop = .12, tipForward = .39;
const bent = blank.getAttribute("position").clone();
for (let i = 0; i < bent.count; i++) {
  const u = Math.max(0, (bent.getY(i) - .18) / (tip[1] - .18));
  bent.setY(i, bent.getY(i) - tipDrop * u ** 3);
  bent.setZ(i, bent.getZ(i) + tipForward * u ** 2);
}
blank.morphAttributes.position = [bent];
const bob = assemble((beam, oval) => {
  oval([0, 0, 0], [0.056, 0.074, 0.056], "#fff3d5");
  oval([0, 0.043, 0], [0.053, 0.048, 0.053], "#f26c52");
  beam([0, 0.05, 0], [0, 0.152, 0], 0.011, 0.007, "#e9c080");
  beam([0, 0.102, 0], [0, 0.15, 0], 0.009, 0.007, "#ff713f");
  beam([0, -0.068, 0], [0, -0.11, 0], 0.009, 0.007, "#735f4f");
});
const foodGeometry = new THREE.IcosahedronGeometry(.03, 0);
const foodMaterials = {
  basic: new THREE.MeshBasicMaterial({ color: "#cbbb81" }),
  bottom: new THREE.MeshBasicMaterial({ color: "#b88c60" }),
  insect: new THREE.MeshBasicMaterial({ color: "#dba45d" }),
  minnow: new THREE.MeshBasicMaterial({ color: "#99cfd0" }),
  plankton: new THREE.MeshBasicMaterial({ color: "#d7edbb" }),
};
const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.56 });
const floatSkin = new THREE.MeshBasicMaterial({ vertexColors: true });
const rippleGeometry = new THREE.RingGeometry(0.79, 1, 36).rotateX(-Math.PI / 2);
const rippleMat = new THREE.MeshBasicMaterial({
  color: "#dcf4e9",
  transparent: true,
  opacity: 0.54,
  depthWrite: false,
  side: THREE.DoubleSide,
});

// One batch, rooted in the water plane even when Kordi rocks backwards.
const droplet = new THREE.SphereGeometry(1, 8, 6);
const foam = new THREE.MeshBasicMaterial({ color: "#d7f8ff", transparent: true, opacity: .8, depthWrite: false });
const drops = Array.from({ length: 12 }, (_, i) => ({
  x: Math.cos(i * 2.4), z: Math.sin(i * 2.4),
  delay: (i % 4) * .016, flight: .21 + (i % 5) * .036,
}));
const dropMatrix = new THREE.Matrix4();

function splash(mesh: THREE.InstancedMesh, time: number, strength: number) {
  mesh.visible = strength > 0 && time > 0 && time < .41;
  if (!mesh.visible) return;
  for (let i = 0; i < drops.length; i++) {
    const { x, z, delay, flight } = drops[i];
    const age = THREE.MathUtils.clamp(time - delay, 0, flight);
    const arc = age * (flight - age);
    const radius = (.07 + age * 1.4) * strength;
    const size = .022 * strength * Math.min(1, arc * 200);
    dropMatrix.makeScale(size, size * (1 + 4 * Math.abs(flight - 2 * age)), size);
    dropMatrix.setPosition(x * radius, 12 * arc * strength, z * radius);
    mesh.setMatrixAt(i, dropMatrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
}

type Arm = RefObject<THREE.Mesh | null>;
const down = new THREE.Vector3(0, -1, 0);
const direction = new THREE.Vector3();
const shoulder = new THREE.Vector3();

export function poseFishingArm(arm: THREE.Mesh | null | undefined, side: -1 | 1, pose: ReturnType<typeof rodPose>,
  turn: number, weight: number, contact?: {x: number; y: number; z: number}) {
  if (!arm) return;
  const right = side === 1;
  direction.set(right ? -.29 : .77, right ? -.18 : -.26, right ? .94 : .59).normalize();
  arm.position.set(right ? .259 : .085, .659 + .15 * pose.lift + (right ? 0 : -.067 + turn * .028),
    .475 - .035 * pose.lift + (right ? .012 : -.031)).addScaledVector(direction, -.235);
  arm.scale.y = 1;
  if (contact && weight > 0) {
    // Rotate a rigid mitten from its own side. Never scale the arm or sleeve
    // to span a distant cheek, wing or tail during the handoff.
    const x = side * THREE.MathUtils.clamp(side * contact.x, .105, .38);
    shoulder.set(side * THREE.MathUtils.clamp(side * x, .21, .305),
      THREE.MathUtils.clamp(contact.y + .055, .46, .72), .385);
    arm.position.lerp(shoulder, weight);
    shoulder.set(x, contact.y - .043, contact.z).sub(arm.position);
    direction.lerp(shoulder.normalize(), weight).normalize();
  }
  arm.quaternion.setFromUnitVectors(down, direction);
}

export function FishingRod({ state, catchModel, leftArm, rightArm, body }: {
  body?: RefObject<THREE.Group | null>;
  state: RefObject<FishingMotion>; catchModel?: ReactNode; leftArm?: Arm; rightArm?: Arm;
}) {
  const water = useMemo(() => ({ point: new THREE.Vector3(), inverse: new THREE.Matrix4(), rotation: new THREE.Quaternion() }), []);
  const pole = useRef<THREE.Mesh>(null);
  const shaft = useRef<THREE.Group>(null),
    float = useRef<THREE.Mesh>(null),
    ring = useRef<THREE.Mesh>(null),
    wake = useRef<THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>>(null);
  const spray = useRef<THREE.InstancedMesh>(null);
  const food = useRef<THREE.Group>(null);
  const thread = useRef<THREE.Line>(null);
  const hook = useRef<THREE.Group>(null);
  const specimenPivot = useRef<THREE.Group>(null);
  const pendulum = useRef({ lastZ: NaN, offset: 0, speed: 0 });
  const line = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(25 * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const thread = new THREE.Line(
      g,
      new THREE.LineBasicMaterial({ color: "#e4f4ec", transparent: true, opacity: 0.92 }),
    );
    thread.frustumCulled = false;
    thread.name = "fishing-line";
    return thread;
  }, []);
  useEffect(() => {
    const batch = spray.current;
    return () => {
      batch?.dispose();
      line.geometry.dispose();
      line.material.dispose();
    };
  }, [line]);
  useFrame((_, dt) => {
    if (!shaft.current || !float.current || !ring.current || !thread.current) return;
    const now = Date.now(),
      m = state.current,
      p = rodPose(m, now, m.reduced);
    const show = catchPose(m, now);
    const gy = 0.654 + 0.15 * p.lift,
      gz = 0.475 - 0.035 * p.lift;
    shaft.current.position.set(0.223, gy, gz);
    shaft.current.rotation.x = p.pitch;
    if (pole.current?.morphTargetInfluences) pole.current.morphTargetInfluences[0] = p.flex;
    const tipY = tip[1] - tipDrop * p.flex, tipZ = tip[2] + tipForward * p.flex;
    const cx = Math.cos(p.pitch),
      sx = Math.sin(p.pitch),
      tx = 0.223 + tip[0],
      ty = gy + tipY * cx - tipZ * sx,
      tz = gz + tipY * sx + tipZ * cx;
    // The hanging float lags behind a moving rod tip, then swings through rest.
    const swing = pendulum.current;
    if (!Number.isFinite(swing.lastZ) || m.reduced || dt > .1 || p.progress >= 1) {
      swing.offset = swing.speed = 0;
    } else {
      swing.offset = THREE.MathUtils.clamp(swing.offset + swing.lastZ - tz, -.23, .23);
      swing.speed = (swing.speed - 105 * swing.offset * dt) * Math.exp(-8 * dt);
      swing.offset = THREE.MathUtils.clamp(swing.offset + swing.speed * dt, -.23, .23);
    }
    swing.lastZ = tz;
    const restY = ty - Math.sqrt(.31 ** 2 - swing.offset ** 2),
      restZ = tz + .026 + swing.offset;
    const clock = m.pendingReelAt ?? now;
    const settle = p.cast && !m.reduced ? -.062 * Math.sin((1 - p.splash) * 9) * p.splash ** 2 : 0;
    const bobbing = settle - p.depth - .035 * p.nibble + (m.reduced ? 0 : .012 * Math.sin((m.reelInputAt ?? clock) * .004));
    const drag = !m.reduced && m.encounter?.motion === "drag" ? p.nibble : 0;
    // Water coordinates belong to the avatar root. Undo the torso's lean
    // and breathing so a long cast doesn't lift the splash into the air.
    const { point, inverse, rotation } = water;
    if (body?.current) {
      const torso = body.current;
      inverse.compose(torso.position, torso.quaternion, torso.scale).invert();
      rotation.copy(torso.quaternion).invert();
    }
    point.set(m.lateral ?? 0, m.waterY + .026, m.distance).applyMatrix4(inverse);
    const fx = THREE.MathUtils.lerp(tx, point.x, p.progress) + .13 * drag + p.sweep,
      fz = THREE.MathUtils.lerp(restZ, point.z, p.progress);
    const fy = THREE.MathUtils.lerp(restY, point.y + .002 + bobbing, p.progress) + p.height;
    float.current.position.set(fx, fy, fz);
    // Stow the tackle while both mittens are occupied. It returns as the fish slips into the pocket.
    const rodScale = show?.rodScale ?? 1;
    shaft.current.scale.setScalar(rodScale);
    shaft.current.visible = rodScale > 0.01;
    float.current.visible = thread.current.visible = !show || show.onLine || (show.pocket >= 1 && rodScale > .99);
    let placement: ReturnType<typeof placeCatch> | undefined;
    if (hook.current && specimenPivot.current) {
      hook.current.visible = Boolean(show && show.pocket < 1);
      if (show) {
        const h = show.hands;
        const wriggle = m.reduced ? 0 : Math.sin(p.reel * 13) * (0.24 - 0.21 * h);
        placement = placeCatch(show, float.current.position, wriggle);
        hook.current.position.set(placement.x, placement.y, placement.z);
        hook.current.rotation.set(0, wriggle, placement.roll);
        hook.current.scale.setScalar(placement.scale);
        // The line meets the mouth on the way out of the water. The hands support the body.
        specimenPivot.current.position.set(...placement.pivot);
        if (show.onLine) {
          const { lip } = placement;
          float.current.position.set(lip.x, lip.y + .102, lip.z);
        }
      }
    }
    const turn = p.pulling && !m.reduced ? Math.sin(p.reel * 38) : 0;
    poseFishingArm(leftArm?.current, -1, p, turn, show?.leftWeight ?? 0, placement?.left);
    poseFishingArm(rightArm?.current, 1, p, turn, show?.armWeight ?? 0, placement?.right);
    float.current.rotation.x = p.tilt - Math.asin(swing.offset / .31) * (1 - p.progress);
    float.current.rotation.z = m.reduced ? 0 : -.42 * drag + Math.sin(now * (p.biting ? 0.018 : 0.005)) * (p.biting ? 0.21 : 0.035);
    const eye = float.current.rotation;
    const eyeY = .09 * Math.cos(eye.z);
    const attr = thread.current.geometry.attributes.position;
    for (let i = 0; i < 25; i++) {
      const u = i / 24;
      attr.setXYZ(
        i,
        THREE.MathUtils.lerp(tx, float.current.position.x - .09 * Math.sin(eye.z), u),
        THREE.MathUtils.lerp(ty, float.current.position.y + eyeY * Math.cos(eye.x), u) - Math.sin(Math.PI * u) * (0.022 + 0.12 * p.progress) * (1 - .94 * p.flex),
        THREE.MathUtils.lerp(tz, float.current.position.z + eyeY * Math.sin(eye.x), u),
      );
    }
    attr.needsUpdate = true;
    if (food.current) {
      const kind = m.encounter?.food as keyof typeof foodMaterials | undefined;
      const visible = Boolean(kind && !p.pulling && p.progress > .986 && now < m.endAt);
      food.current.visible = visible;
      if (visible && kind) {
        const age = Math.max(0, (now - m.castAt - 860) / 1000);
        const drift = m.reduced ? 0 : age;
        const cloud = kind === "plankton";
        food.current.position.set(fx, point.y - .005, fz);
        for (let i = 0; i < food.current.children.length; i++) {
          const crumb = food.current.children[i] as THREE.Mesh;
          crumb.visible = cloud || i === 0;
          if (!crumb.visible) continue;
          crumb.material = foodMaterials[kind];
          const angle = i * 2.4 + drift * .4;
          const spread = cloud ? (.08 + i * .035) * (p.biting ? .48 : 1) : .06;
          crumb.position.set(Math.cos(angle) * spread, kind === "bottom" ? -.10 * Math.min(1, age) : 0,
            Math.sin(angle) * spread + (kind === "minnow" ? .12 * Math.sin(drift * 6) : 0));
          crumb.scale.set(kind === "minnow" ? 2.5 : 1, .62, kind === "insect" ? 1.8 : 1);
        }
      }
    }
    if (wake.current) {
      wake.current.visible = p.splash > 0;
      wake.current.position.copy(point);
      wake.current.quaternion.copy(rotation);
      wake.current.scale.setScalar(.105 + (m.caught ? .66 : .43) * (1 - p.splash ** 2));
      wake.current.material.opacity = .68 * p.splash;
    }
    if (spray.current) {
      splash(spray.current, p.reel - REEL_TUGS[1] + .06, p.drag);
      if (spray.current.visible) {
        spray.current.position.copy(point);
        spray.current.quaternion.copy(rotation);
      }
    }
    // The initial splash stays at the bite. A smaller wake follows the fish.
    const churn = p.drag > 0 && p.progress > .62;
    ring.current.visible = (p.cast && p.progress >= 1) || Boolean(churn);
    ring.current.quaternion.copy(rotation);
    if (churn) {
      ring.current.position.set((m.lateral ?? 0) * p.progress, m.waterY + .024, m.distance * p.progress).applyMatrix4(inverse);
    } else ring.current.position.set(fx, point.y - .002, fz);
    const size = p.biting
      ? 0.2 + 0.065 * Math.sin(now * 0.013)
      : 0.119 + .06 * p.nibble + 0.014 * Math.sin(clock * 0.003);
    if (churn) {
      ring.current.scale.setScalar((.12 + .2 * p.drag + .13 * p.surge) * THREE.MathUtils.smoothstep(p.progress, .62, .86));
    } else ring.current.scale.setScalar(m.reduced ? 0.14 : size);
  });
  return (
    <group dispose={null} name="held-fishing-tackle">
      <group ref={shaft} name="fishing-rod">
        <mesh ref={pole} args={[blank, skin]} />
      </group>
      <group ref={hook} visible={false} name="caught-fish-pose">
        <group ref={specimenPivot}>{catchModel}</group>
      </group>
      <primitive ref={thread} object={line} />
      <group ref={food} visible={false} name="fishing-food">
        {Array.from({ length: 7 }, (_, i) => <mesh key={i} geometry={foodGeometry} material={foodMaterials.basic} />)}
      </group>
      <mesh name="fishing-float" ref={float} geometry={bob} material={floatSkin} />
      <mesh ref={wake} visible={false} geometry={rippleGeometry}>
        <meshBasicMaterial color="#d9faff" transparent depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <instancedMesh ref={spray} args={[droplet, foam, drops.length]} visible={false} frustumCulled={false} />
      <mesh ref={ring} geometry={rippleGeometry} material={rippleMat} />
    </group>
  );
}
