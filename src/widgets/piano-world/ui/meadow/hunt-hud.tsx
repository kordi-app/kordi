"use client";

import { useLayoutEffect, useRef } from "react";
import { PotionArt } from "../yeoul/potion-art";
import { useStoreValue } from "@/shared/lib/react/value-store";
import type { Action } from "../../engine/meadow-hunt";
import type { Session } from "./session";
import { huntKeys, matchesKey } from "../world-keys";
import styles from "./hunt.module.css";

function Glyph({ action }: { action: Action }) {
  if (action === "health" || action === "focus") return <PotionArt item={action} size={38} />;
  return (
    <svg
      viewBox="0 0 44 44"
      width="36"
      height="36"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {action === "cut" ? (
        <>
          <path d="M14 27 30 7 39 4 36 14 17 30Z" fill="#b1ddf1" stroke="#fffce7" strokeWidth="1.6" />
          <path d="M17 27 39 4" stroke="#fff" strokeWidth="2" />
          <path d="m6 37 9-9m-5-6 12 12M4 35l4 4" stroke="#ffda82" strokeWidth="4" />
        </>
      ) : (
        <>
          <path d="M5 34Q5 7 36 6Q17 12 10 35Z" fill="#78dace" stroke="#ffeca6" strokeWidth="1.5" />
          <path d="M13 35Q19 18 38 12M19 36Q26 24 38 20" stroke="#ebfff5" strokeWidth="2" />
          <path d="m31 24 2 6 6 2-6 2-2 6-2-6-6-2 6-2Z" fill="#ffe59a" />
        </>
      )}
    </svg>
  );
}

function Revival({ session, english, onReturn }: { session: Session; english: boolean; onReturn: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { revival, drinking, failed } = useStoreValue(session.stats);
  useLayoutEffect(() => {
    const panel = dialog.current!;
    panel.showModal();
    return () => panel.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className={styles.defeat}
      aria-labelledby="revival-title"
      aria-describedby="revival-description"
      onCancel={e => e.preventDefault()}
      onKeyDown={e => e.stopPropagation()}
    >
      <PotionArt item="revival" size={58} />
      <h2 id="revival-title">{english ? "You fell" : "쓰러졌습니다"}</h2>
      <p>{english ? "Use a revival stone?" : "부활석 아이템을 사용하시겠습니까?"}</p>
      <div id="revival-description">
        <strong>{english ? "Revival stones" : "보유 부활석"} × {revival}</strong>
        <p>{revival || drinking
          ? english ? "Use one to keep your Notes and revive here with full HP and FP." : "1개를 쓰면 노트를 지키고 이 자리에서 HP와 FP를 모두 회복합니다."
          : english ? "You have no stones. Moa sells them in Yeoul Village." : "부활석이 없습니다. 여울마을의 모아에게 구입할 수 있어요."}</p>
        <p className={styles.loss}>{english
          ? "Choose No or reconnect to revive in Yeoul Village and lose all your Notes."
          : "아니오를 선택하거나 재접속하면 여울마을에서 부활하고 보유 노트를 모두 잃습니다."}</p>
      </div>
      {failed && <p role="alert">{english ? "Could not confirm stone use. Try again." : "부활석 사용을 확인할 수 없어요. 다시 시도해 주세요."}</p>}
      <footer>
        <button type="button" disabled={drinking} onClick={onReturn}>{english ? "No" : "아니오"}</button>
        <button type="button" disabled={drinking || !revival} onClick={() => void session.revive()}>{english ? "Yes" : "네"}</button>
      </footer>
    </dialog>
  );
}

export function HuntHud({
  session,
  english,
  onGesture,
  onReturn,
}: {
  session: Session;
  english: boolean;
  onGesture: () => void;
  onReturn: () => void;
}) {
  const { clear, stats } = session;
  const { attach: attachNumbers } = session.damage;
  const view = useStoreValue(stats);
  const labels = english
    ? { cut: "Attack", chord: "Chord slash", health: "HP potion", focus: "FP potion" }
    : { cut: "기본 공격", chord: "화음 베기", health: "HP 물약", focus: "FP 물약" };
  useLayoutEffect(() => {
    function syncVisibility() {
      session.enable(!document.hidden);
    }
    syncVisibility();
    function key(e: KeyboardEvent) {
      if (e.type === "keyup") {
        if (matchesKey(e.code, huntKeys.cut)) session.release("keyboard");
        return;
      }
      if (
        e.repeat ||
        e.defaultPrevented ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        e.isComposing ||
        (e.target instanceof Element &&
          e.target.closest("input,textarea,select,[contenteditable=true],[role=dialog],dialog"))
      )
        return;
      for (const [action, letter] of Object.entries(huntKeys)) {
        if (!matchesKey(e.code, letter)) continue;
        e.preventDefault();
        onGesture();
        void session.press(action as Action, "keyboard");
      }
    }
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", key);
    window.addEventListener("blur", clear);
    document.addEventListener("visibilitychange", syncVisibility);
    return () => {
      session.enable(false);
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", key);
      window.removeEventListener("blur", clear);
      document.removeEventListener("visibilitychange", syncVisibility);
    };
  }, [clear, session, onGesture]);
  if (view.down) return view.chooseRevival
    ? <Revival session={session} english={english} onReturn={onReturn} />
    : null;
  return (
    <>
      <div ref={attachNumbers} className={styles.numbers} aria-hidden />
      <div className={styles.hunt} data-hunt="">
        {view.failed && (
          <span role="alert">
            {english ? "Could not confirm potion use." : "물약 사용을 확인할 수 없어요."}
          </span>
        )}
        <div className={styles.vitals}>
          <span>
            HP <meter min={0} max={view.maxHp} value={view.hp} aria-label="HP" />
            {view.hp}
          </span>
          <span>
            FP <meter min={0} max={view.maxFp} value={view.fp} aria-label="FP" />
            {view.fp}
          </span>
        </div>
        <div className={styles.actions}>
          {(["health", "focus", "chord", "cut"] as const).map((action) => {
            const potion = action === "health" || action === "focus";
            const cost = potion ? 0 : view.costs[action];
            const blocked =
              view.fp < cost ||
              (potion &&
                (view.drinking ||
                  !view[action] ||
                  (action === "health" ? view.hp === view.maxHp : view.fp === view.maxFp)));
            const mouse = potion ? "" : (action === "chord" ? "Shift+" : "") + (english ? "Left click" : "좌클릭");
            const hint = labels[action] + (cost ? " · " + cost + " FP" : "") + (mouse ? " · " + mouse : "");
            return (
              <button
                type="button"
                key={action}
                data-action={action}
                disabled={blocked}
                title={hint}
                aria-label={hint}
                aria-keyshortcuts={huntKeys[action]}
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  onGesture();
                  void session.press(action, e.pointerId);
                  e.preventDefault();
                }}
                onLostPointerCapture={(e) => {
                  if (action === "cut") session.release(e.pointerId);
                }}
                onClick={(e) => {
                  if (!e.detail) {
                    onGesture();
                    void session.press(action);
                  }
                }}
              >
                <Glyph action={action} />
                <kbd>{huntKeys[action]}</kbd>
                {potion && <small>{view[action]}</small>}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}
