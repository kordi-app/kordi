"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useRef, useState } from "react";
import * as T from "three";
import { KordiModel, type KordiMotion } from "@/entities/character/three";
import { entrance, meadowBounds, meadowTerrain } from "../../engine/meadow";
import { barn, lambHomes, pastureBounds, pastureEntry, pastureTerrain } from "../../engine/pasture";
import { isHuntingField, type HuntingField } from "../../engine/hunting-field";
import { arrivalPoint, PORTAL_RADIUS, REGIONS } from "../../engine/regions";
import { Portal } from "../portal";
import { Pasture } from "./pasture";
import { terrainGround } from "../../engine/terrain";
import { createCameraFloor, trackCameraFloor } from "../../engine/camera-floor";
import { createPlayerSim, placePlayer, walk, bodyLanguage, jumpAndFall } from "../../engine/player";
import { idleInput, JUMP_BUFFER } from "../../engine/physics";
import { createHallCamera, followHall } from "../island/hall-camera";
import { DEFAULT_APPEARANCE } from "@/entities/character";
import { start } from "tone";
import { Meadow } from "./meadow";
import { Battle, Sword } from "./battle";
import { bindHuntMouse } from "./hunt-mouse";
import { HuntHud } from "./hunt-hud";
import { carryVitals, createSession, type Session } from "./session";

import styles from "./walk.module.css";

function soundOn() {
  void start();
}

const meadowStops = [
  { label: "입구", ...entrance, yaw: 0 },
  { label: "남쪽 빈터", x: 1.62, z: 10, yaw: 0 },
  { label: "풍차 언덕", x: -10.8, z: 14, yaw: 0.58 },
  { label: "수련 연못", x: 18, z: 15.2, yaw: 0.01 },
  { label: "북쪽 빈터", x: 3, z: -13, yaw: 0 },
  { label: "목장 가는 길", ...arrivalPoint("meadow", "pasture"), yaw: 0 },
  { label: "귀환길", x: 0, z: 28, yaw: Math.PI },
];
const overview = new T.Vector3(0, 3, 7);
const stationary = idleInput();
const pastureStops = [
  { label: "목장 입구", ...pastureEntry, yaw: 0 },
  { label: "방울양", x: lambHomes[0].x + 1.55, z: lambHomes[0].z + 3.62, yaw: 0, target: lambHomes[0] },
  { label: "중앙 풀밭", x: -8.4, z: -3.4, yaw: 0 },
  { label: "서쪽 언덕", x: -11.8, z: 10, yaw: .2 },
  { label: "북쪽 무리", x: 1, z: -8.5, yaw: 0 },
  { label: "헛간", x: barn.x - 1, z: pastureBounds.zMin + .6, yaw: -.08 },
];
const directions: Record<string, "up" | "down" | "left" | "right"> = {
  KeyW: "up",
  ArrowUp: "up",
  KeyS: "down",
  ArrowDown: "down",
  KeyA: "left",
  ArrowLeft: "left",
  KeyD: "right",
  ArrowRight: "right",
};

function createWalk(field: HuntingField, previous?: Session) {
  const pasture = field === "pasture";
  const stops = pasture ? pastureStops : meadowStops;
  const env = { bounds: pasture ? pastureBounds : meadowBounds, course: null,
    island: pasture ? pastureTerrain : meadowTerrain, props: [], players: [] };
  const player = createPlayerSim(new T.Vector3());
  const orbit = createHallCamera();
  const state = {
    player,
    session: createSession(undefined, field),
    env, stops, pasture, region: REGIONS[field],
    orbit,
    floor: createCameraFloor(),
    aim: new T.Vector3(),
    angles: 0,
    keys: idleInput(),

    jumpTo(index: number) {
      const stop: { x: number; z: number; yaw: number; target?: { x: number; z: number } } = stops[index];
      const { x, z, yaw } = stop;
      placePlayer(player, x, state.session.fight.heightAt(x, z), z);
      player.heading = !pasture && index === 1 ? Math.atan2(-x, 7.75 - z) : index === 4 ? Math.PI : yaw;
      if (stop.target) player.heading = Math.atan2(stop.target.x - x, stop.target.z - z);
      state.angles = yaw;
      state.floor = createCameraFloor();
      orbit.ready = false;
    },
  };
  if (previous) carryVitals(previous, state.session);
  state.jumpTo(pasture ? 0 : previous ? 5 : 1);
  return state;
}
function Explore({
  pet,
  state,
  panorama,
  setPanorama,
  cross,
}: {
  cross: (to: HuntingField) => void;
  state: ReturnType<typeof createWalk>;
  pet: boolean;
  panorama: boolean;
  setPanorama: (on: boolean) => void;
}) {
  const avatar = useRef<T.Group>(null);
  const sun = useRef<T.DirectionalLight>(null);
  const motion = useRef<KordiMotion>({
    phase: 0,
    amount: 0,
    emote: null,
    land: 0,
    stretch: 0,
    lean: 0,
    bank: 0,
  });
  const element = useThree((s) => s.gl.domElement);
  const { orbit, keys, session, env, pasture } = state;
  const { theme, portals } = state.region;
  const gates = portals.filter(portal => isHuntingField(portal.to));
  const crossing = useRef(false);
  const sim = useRef(state.player);
  useEffect(() => {
    const down = new Set<string>();
    const pointers = new Map<number, { x: number; y: number; move: boolean }>();
    function press(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const active = e.type === "keydown";
      if (e.code === "Space" && e.target instanceof HTMLButtonElement) return;
      if (directions[e.code] || e.code === "Space") {
        e.preventDefault();
        if (active) setPanorama(false);
      }
      if (active) down.add(e.code);
      else down.delete(e.code);
      if (directions[e.code]) keys[directions[e.code]] = active;
      if (e.code === "Space") {
        keys.jumpHeld = active;
        if (!e.repeat && active) keys.jump = true;
      }
      keys.runHeld = down.has("ShiftLeft") || down.has("ShiftRight");
    }
    function reset() {
      pointers.clear();
      down.clear();
      Object.assign(keys, idleInput());
    }
    function start(e: PointerEvent) {
      element.focus({ preventScroll: true });
      setPanorama(false);
      if (e.pointerType === "mouse") return;
      const rect = element.getBoundingClientRect();
      pointers.set(e.pointerId, {
        x: e.clientX,
        y: e.clientY,
        move: e.pointerType === "touch" && e.clientX - rect.left < rect.width / 2,
      });
      element.setPointerCapture(e.pointerId);
    }
    function drag(e: PointerEvent) {
      const last = pointers.get(e.pointerId);
      if (!last) return;
      const dx = e.clientX - last.x,
        dy = e.clientY - last.y;
      if (last.move) {
        const s = Math.max(58, Math.hypot(dx, dy));
        keys.stickX = dx / s;
        keys.stickZ = dy / s;
      } else {
        state.angles -= dx * 0.0045;
        last.x = e.clientX;
      }
    }
    function end(e: PointerEvent) {
      if (pointers.get(e.pointerId)?.move) keys.stickX = keys.stickZ = 0;
      pointers.delete(e.pointerId);
    }
    const unbind = bindHuntMouse(element, session, dx => { state.angles -= dx * 0.0045; });
    element.setAttribute("tabindex", "0");
    window.addEventListener("keydown", press);
    window.addEventListener("keyup", press);
    window.addEventListener("blur", reset);
    element.addEventListener("pointerdown", start);
    element.addEventListener("pointermove", drag);
    element.addEventListener("lostpointercapture", end);
    return () => {
      unbind();
      window.removeEventListener("keydown", press);
      window.removeEventListener("keyup", press);
      window.removeEventListener("blur", reset);
      element.removeEventListener("pointerdown", start);
      element.removeEventListener("pointermove", drag);
      element.removeEventListener("lostpointercapture", end);
      reset();
    };
  }, [element, keys, state, setPanorama, session]);
  useFrame(({ camera }, delta) => {
    const dt = Math.min(0.05, delta);
    const m = motion.current;
    const player = sim.current;
    const blocked = !session.active || !!session.fight.down;
    if (blocked) player.vx = player.vz = player.jumpBuffer = 0;
    const { speed, travelHeading, inputHeading } = walk(
      player, blocked ? stationary : keys, dt, env, m, state.angles, session.active ? session.fight.knockback : undefined,
    );
    const p = player.pos;
    const hit = terrainGround(env.island, p.x, p.z, p.y);
    const ground = { height: hit.height, midi: null, black: false, platform: null, solid: hit.index };
    const landing = !session.active ? null : jumpAndFall(
      player,
      m,
      dt,
      ground,
      { pressed: !blocked && keys.jump, held: !blocked && keys.jumpHeld, buffer: JUMP_BUFFER },
      env,
    );
    Object.assign(keys, { jump: false });
    if (!blocked && !player.airborne && !crossing.current) {
      const gate = gates.find(g => Math.hypot(g.x - p.x, g.z - p.z) < PORTAL_RADIUS);
      if (gate && isHuntingField(gate.to)) {
        crossing.current = true;
        cross(gate.to);
      }
    }
    session.steer(inputHeading);
    bodyLanguage(player, m, dt, speed, session.fight.swing ? player.heading : travelHeading);
    if (avatar.current) {
      avatar.current.position.copy(p);
      avatar.current.rotation.y = player.heading;
    }
    followHall(
      orbit,
      camera.position,
      state.aim,
      p,
      trackCameraFloor(state.floor, env.island, 0, player, ground, !!landing),
      state.angles,
      { x: 0, y: 12, z: 14 },
      dt,
      "meadow",
    );
    camera.lookAt(state.aim);
    if (panorama) {
      camera.position.set(-2, pasture ? 51 : 40, 47);
      camera.lookAt(0, 4, pasture ? 0 : 8);
    }
    if (sun.current) {
      const focus = panorama ? overview : p;
      sun.current.position.set(focus.x - 19, focus.y + 34, focus.z + 13);
      sun.current.target.position.copy(focus);
      sun.current.target.updateMatrixWorld();
    }
  }, -1);
  return (
    <>
      <color attach="background" args={[theme.background]} />
      <fog attach="fog" args={[theme.background, panorama ? 62 : theme.fog[0], panorama ? 127 : theme.fog[1]]} />
      <hemisphereLight args={[theme.sky, theme.ground, theme.ambient]} />
      <directionalLight
        ref={sun}
        intensity={theme.sun}
        color={theme.sunColor}
        castShadow
        shadow-mapSize={[1536, 1536]}
        shadow-normalBias={0.038}
        shadow-bias={-0.0003}
        shadow-camera-left={-26}
        shadow-camera-right={26}
        shadow-camera-top={26}
        shadow-camera-bottom={-26}
        shadow-camera-far={93}
      />
      {pasture ? <Pasture player={panorama ? overview : state.player.pos} /> : <Meadow player={panorama ? overview : state.player.pos} />}
      {gates.map(gate => <Portal key={gate.to} portal={gate} glow={false} />)}
      <Battle overview={panorama ? overview : undefined} session={session} sim={sim} pet={pet} sound />
      <KordiModel
        ref={avatar}
        scale={1.6}
        motion={motion}
        petAttack={session.water}
        grip={session.pose}
        weapon={(skin) => <Sword session={session} skin={skin} />}
        appearance={pet ? { ...DEFAULT_APPEARANCE, pet: "moon-whale" } : DEFAULT_APPEARANCE}
      />
    </>
  );
}

/** Local playtest only. Does not create a public region link, a session, or a lobby. */
export function MeadowWalk({ field = "meadow" }: { field?: HuntingField }) {
  return <FieldPreview key={field} field={field} />;
}

function FieldPreview({ field }: { field: HuntingField }) {
  const [state, setState] = useState(() => createWalk(field));
  const [panorama, setPanorama] = useState(false);
  const [pet, setPet] = useState(false);
  return (
    <main className={styles.field}>
      <Canvas
        shadows="percentage"
        dpr={[1, 1.5]}
        gl={{ antialias: true }}
        camera={{ fov: 45, near: 0.1, far: 185 }}
      >
        <Suspense fallback={null}>
          <Explore key={state.region.id} cross={to => setState(createWalk(to, state.session))} pet={pet} state={state} panorama={panorama} setPanorama={setPanorama} />
        </Suspense>
      </Canvas>
      {!panorama && <HuntHud onReturn={() => window.location.reload()} session={state.session} english={false} onGesture={soundOn} />}
      <div className={styles.heading}>
        <span> K O R D I　 /　{state.pasture ? "02" : "01"} </span>
        <strong>{state.pasture ? "노을방울 목장" : "바람꽃 초원"}</strong>
      </div>
      <div className={styles.routes}>
        <nav aria-label="미리보기 위치">
          {state.stops.map(({ label }, i) => (
            <button
              key={label}
              onClick={(e) => {
                state.jumpTo(i);
                setPanorama(false);
                e.currentTarget.blur();
              }}
            >
              {label}
            </button>
          ))}
          <button aria-pressed={pet} onClick={() => setPet(!pet)}>
            {pet ? "달고래 동행 중" : "달고래 동행"}
          </button>
        </nav>
        <span className={styles.desk}>
          WASD 이동　Shift 달리기　Space 점프　좌클릭/J 약공격　Shift+좌클릭/K 강공격　1 · 2 물약
        </span>
        <span className={styles.touch}>왼쪽을 밀어 이동　 오른쪽을 밀어 회전</span>
      </div>
      <button className={styles.panorama} aria-pressed={panorama} onClick={() => setPanorama(!panorama)}>
        {panorama ? "걷기 시점" : state.pasture ? "목장 전경" : "초원 전경"}
      </button>
    </main>
  );
}
