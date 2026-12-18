"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useRef, useState } from "react";
import * as T from "three";
import { KordiModel, type KordiMotion } from "@/entities/character/three";
import { entrance, fieldHeight, meadowBounds, meadowTerrain } from "../../engine/meadow";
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
import { createSession } from "./session";

import styles from "./walk.module.css";

function soundOn() {
  void start();
}

const stops = [
  { label: "입구", ...entrance, yaw: 0 },
  { label: "남쪽 빈터", x: 1.62, z: 10, yaw: 0 },
  { label: "풍차 언덕", x: -10.8, z: 14, yaw: 0.58 },
  { label: "수련 연못", x: 18, z: 15.2, yaw: 0.01 },
  { label: "북쪽 빈터", x: 3, z: -13, yaw: 0 },
  { label: "귀환길", x: 0, z: 28, yaw: Math.PI },
];
const overview = new T.Vector3(0, 3, 7);
const stationary = idleInput();
const env = { bounds: meadowBounds, course: null, island: meadowTerrain, props: [], players: [] };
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

function createWalk() {
  const player = createPlayerSim(new T.Vector3());
  const orbit = createHallCamera();
  const state = {
    player,
    session: createSession(),
    orbit,
    floor: createCameraFloor(),
    aim: new T.Vector3(),
    angles: 0,
    keys: idleInput(),

    jumpTo(index: number) {
      const { x, z, yaw } = stops[index];
      placePlayer(player, x, fieldHeight(x, z), z);
      player.heading = index === 1 ? Math.atan2(-x, 7.75 - z) : index === 4 ? Math.PI : yaw;
      state.angles = yaw;
      state.floor = createCameraFloor();
      orbit.ready = false;
    },
  };
  state.jumpTo(1);
  return state;
}
function Explore({
  pet,
  state,
  panorama,
  setPanorama,
}: {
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
  const { orbit, keys, session } = state;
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
    const hit = terrainGround(meadowTerrain, p.x, p.z, p.y);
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
      trackCameraFloor(state.floor, meadowTerrain, 0, player, ground, !!landing),
      state.angles,
      { x: 0, y: 12, z: 14 },
      dt,
      "meadow",
    );
    camera.lookAt(state.aim);
    if (panorama) {
      camera.position.set(-2, 40, 47);
      camera.lookAt(0, 4, 8);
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
      <color attach="background" args={["#c6e8f3"]} />
      <fog attach="fog" args={["#c6e8f3", panorama ? 46 : 26, panorama ? 109 : 89]} />
      <hemisphereLight args={["#fff9ed", "#d1a472", 1.61]} />
      <directionalLight
        ref={sun}
        intensity={2.08}
        color="#fff2cf"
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
      <Meadow player={panorama ? overview : state.player.pos} />
      <Battle session={session} sim={sim} pet={pet} sound />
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
export function MeadowWalk() {
  const [state] = useState(createWalk);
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
          <Explore pet={pet} state={state} panorama={panorama} setPanorama={setPanorama} />
        </Suspense>
      </Canvas>
      {!panorama && <HuntHud onReturn={() => window.location.reload()} session={state.session} english={false} onGesture={soundOn} />}
      <div className={styles.heading}>
        <span> K O R D I　 /　01 </span>
        <strong>바람꽃 초원</strong>
      </div>
      <div className={styles.routes}>
        <nav aria-label="미리보기 위치">
          {stops.map(({ label }, i) => (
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
        {panorama ? "걷기 시점" : "초원 전경"}
      </button>
    </main>
  );
}
