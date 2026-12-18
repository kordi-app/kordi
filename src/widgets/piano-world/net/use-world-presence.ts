"use client";

import { isHuntingField } from "../engine/hunting-field";
import { synchronizeWorld } from "../world-clock";
import { IDLE_ROD } from "@/entities/character";
import type { LiftChannel } from "../engine/falls-lift";
import type { FishingFx } from "./protocol";
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { bffClient, type ApiSchema } from "@/shared/api";
import { WORLD_SOCKET_URL } from "@/shared/config/api";
import type { EmoteId } from "../engine/interactables";
import { PROTOCOL_VERSION } from "../engine/world-contract";
import {
  CLOSE_FULL,
  REPLACED_REASON,
  encodeClientMessage,
  PING_INTERVAL_MS,
  parseServerMessage,
  type BallState,
  type CaveReplyMessage,
  type ClientMessage,
  type CourseRecordMessage,
  type MoveMessage,
  type MusicBoxReplyMessage,
  type RemotePlayer,
} from "./protocol";

export type PresenceStatus = "connecting" | "online" | "full" | "offline" | "disabled";

export interface PresenceInfo {
  status: PresenceStatus;
  channel: number | null;
  /** everyone connected, across all channels */
  online: number;
  /** names of the other people in my channel */
  others: { id: string; name: string }[];
  /** people per region, for portal signs */
  regionCounts: Record<string, number>;
}

/** A ball's state from the channel, how long ago (ms) it was true, and whether it was my own message coming back. */
export interface BallNews {
  state: BallState;
  age: number;
  fromMe: boolean;
}

const NO_NEWS: readonly BallNews[] = [];

const SEND_INTERVAL_MS = 100;
const MAX_RETRY_MS = 30_000;

/** A new socket announces its position even when its predecessor was standing on the same spot. */
export function createMoveEncoder() {
  let sentAt = -Infinity;
  let lastFrame = "";
  let sample: MoveMessage | null = null;
  let repeatContact = false;

  return (x: number, y: number, z: number, h: number, m: number | null, e: EmoteId | null, contactChanged = false, ride?: number) => {
    if (
      !repeatContact && sample &&
      sample.x === x && sample.y === y && sample.z === z &&
      sample.h === h && sample.m === m && sample.e === e && sample.ride === ride
    ) return null;

    const now = performance.now();
    if (!contactChanged && now - sentAt < SEND_INTERVAL_MS) return null;
    sample = { x, y, z, h, m, e, ride };
    const frame = encodeClientMessage({ x: +x.toFixed(2), y: +y.toFixed(2), z: +z.toFixed(2), h: +h.toFixed(2), m, e, ride });
    if (frame === lastFrame && !repeatContact) return null;

    // A contact can arrive during the server throttle. Confirm it once even if the player stops.
    repeatContact = contactChanged;
    sentAt = now;
    lastFrame = frame;
    return frame;
  };
}

/**
 * Connects to the shared piano world. Remote positions live in a ref (updated
 * ~10×/s, read every frame by the scene) so they never re-render React; only
 * the HUD-level info (who's here, how many online) is state.
 *
 * If the world is full or the server is unreachable, the scene simply keeps
 * working single-player.
 */
/** What the server tells me that the page acts on (beyond who's where). */
export interface PresenceHandlers {
  onReplaced: () => void;
  /** a jump-course reward the server confirmed */
  onRecord: (record: CourseRecordMessage) => void;
  /**
   * the star steps are open in my channel for `leftMs` more: `rung` when
   * someone just rang the bell, not when I joined a channel where it already was
   */
  onBell: (leftMs: number, rung: boolean) => void;
  /** the server gave me a reward item (the whale's pet, the cave's necklace): my look now has it on */
  onReward: (item: string) => void;
  /** the server's answer to my claim on the cave's necklace */
  onCaveReply: (reply: CaveReplyMessage) => void;
  onMusicBoxReply: (reply: MusicBoxReplyMessage) => void;
}

/**
 * @param region joins that region's channels; reconnects when it changes
 * @param signedIn members prove who they are with a one-time ticket, so the server can award their crowns
 */
export function useWorldPresence(name: string, region: string, signedIn: boolean, handlers: PresenceHandlers) {
  const reportReplaced = useEffectEvent(() => handlers.onReplaced());
  const reportRecord = useEffectEvent((record: CourseRecordMessage) => handlers.onRecord(record));
  const reportBell = useEffectEvent((leftMs: number, rung: boolean) => handlers.onBell(leftMs, rung));
  const reportReward = useEffectEvent((item: string) => handlers.onReward(item));
  const reportCaveReply = useEffectEvent((reply: CaveReplyMessage) => handlers.onCaveReply(reply));
  const reportMusicBoxReply = useEffectEvent((reply: MusicBoxReplyMessage) => handlers.onMusicBoxReply(reply));
  const serverVersion = useRef(0);
  const supportsFishFx = useRef(false);
  const remotes = useRef(new Map<string, RemotePlayer>());
  /** ball news not yet taken by the scene (see takeBallNews) */
  const lift = useRef<LiftChannel | null>(null);
  const hallChannel = useRef<number | null>(null);
  const ballNews = useRef<BallNews[]>([]);
  const [info, setInfo] = useState<PresenceInfo>({
    status: "connecting",
    channel: null,
    online: 0,
    others: [],
    regionCounts: {},
  });
  const socketRef = useRef<WebSocket | null>(null);
  // One admission per mounted world, including region hops and socket retries.
  const guestActivitySocket = useRef<WebSocket | null>(null);
  const guestVisitId = useRef<string | undefined>(undefined);
  const courierSession = useRef<string | undefined>(undefined);
  const myId = useRef<string | null>(null);
  const encodeMove = useRef<ReturnType<typeof createMoveEncoder> | null>(null);

  const syncOthers = useCallback(() => {
    const others = [...remotes.current.values()].map(({ id, name }) => ({ id, name }));
    setInfo((prev) => ({ ...prev, others }));
  }, []);

  useEffect(() => {
    let disposed = false;
    const abort = new AbortController();
    let retryMs = 1_000;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    /** keeps an idle connection (standing still, a quiet tab) from timing out on the server */
    let heartbeat: ReturnType<typeof setInterval> | undefined;
    /**
     * This effect's own socket. Cleanup must close *this* one: socketRef is
     * shared with the next effect run, and a closing socket's events arrive
     * after the next one has already connected.
     */
    let live: WebSocket | null = null;

    const followsHallChannel = region === "hall" || region === "citadel" || region === "yeoul";
    const connect = () => {
      const preferred = followsHallChannel && hallChannel.current
        ? "&channel=" + hallChannel.current : "";
      const identity = signedIn ? "member=1" : `name=${encodeURIComponent(name)}`;
      const socket = new WebSocket(
        `${WORLD_SOCKET_URL}?region=${encodeURIComponent(region)}&${identity}&v=${PROTOCOL_VERSION}${preferred}`,
      );
      serverVersion.current = 0;
      live = socket;
      socketRef.current = socket;
      setInfo((prev) => ({ ...prev, status: "connecting" }));

      // Members are seated only after authentication. Keep the one-use ticket out of the URL.
      if (signedIn) {
        socket.onopen = async () => {
          try {
            const { ticket } = await bffClient
              .post("world/ticket", { signal: abort.signal, retry: { methods: ["post"], limit: 3 } })
              .json<ApiSchema<"WorldTicketResponse">>();
            if (disposed || socket.readyState !== WebSocket.OPEN) return;
            courierSession.current ??= globalThis.crypto?.randomUUID?.();
            socket.send(encodeClientMessage({ t: "auth", ticket, courierSession: courierSession.current }));
          } catch {
            // A failed ticket request follows the same backoff as a dropped connection.
            if (!disposed) socket.close();
          }
        };
      }

      socket.onmessage = (event) => {
        // a socket on its way out (region hop, name change) must not touch the new one's state
        if (disposed) return;
        const message = parseServerMessage(event.data as string);
        if (!message) return;
        // A rolling deploy may still route us to a shared field server.
        if (isHuntingField(region) && (message.t === "join" || message.t === "moves" ||
            message.t === "look" || message.t === "leave" || message.t === "fishFx")) return;
        switch (message.t) {
          case "clock":
            synchronizeWorld(message.serverTime);
            break;
          case "welcome":
            if (message.serverTime != null) synchronizeWorld(message.serverTime);
            // A server without region support would mix every region into one
            // room — outside the hub, stay solo rather than show strangers
            if (message.region === undefined && region !== "hall") {
              disposed = true;
              socket.close();
              setInfo({ status: "disabled", channel: null, online: 0, others: [], regionCounts: {} });
              return;
            }
            retryMs = 1_000;
            myId.current = message.id;
            serverVersion.current = message.v ?? 1;
            supportsFishFx.current = message.fishFx === true;
            clearInterval(heartbeat);
            heartbeat = setInterval(() => {
              if (socket.readyState === WebSocket.OPEN) socket.send(encodeClientMessage({ t: "ping" }));
            }, PING_INTERVAL_MS);
            remotes.current = isHuntingField(region) ? new Map() : new Map(
              message.players.filter((p) => p.id !== message.id).map((p) => [p.id, p]),
            );
            encodeMove.current = createMoveEncoder();
            setInfo({
              status: "online",
              channel: isHuntingField(region) ? null : message.ch,
              online: message.online,
              others: [],
              regionCounts: message.regions ?? {},
            });
            syncOthers();
            if (followsHallChannel) hallChannel.current = message.ch;
            lift.current = message.lift ? {
              trip: message.lift,
              request(startedAt, callTop) {
                if (socket.readyState === WebSocket.OPEN) socket.send(encodeClientMessage({ t: "lift", startedAt, callTop }));
              },
            } : null;
            // this channel's balls, where they are now (anything queued was for the last channel)
            ballNews.current = (message.balls ?? []).map(({ age, ...state }) => ({ state, age, fromMe: false }));
            // always, even 0: the sky I opened elsewhere isn't open in this channel
            if (message.sky !== undefined) reportBell(message.sky, false);
            if (!signedIn && message.guestVisits === true) {
              guestVisitId.current ??= globalThis.crypto?.randomUUID?.();
              if (guestVisitId.current) {
                socket.send(encodeClientMessage({ t: "guestVisit", visitId: guestVisitId.current }));
                if (message.guestActivity) guestActivitySocket.current = socket;
              }
            }
            break;
          case "look": {
            const remote = remotes.current.get(message.id);
            if (!remote) break;
            // signed-in members may come with their verified nickname
            const renamed = typeof message.name === "string" && message.name !== remote.name;
            remotes.current.set(message.id, {
              ...remote,
              look: message.look,
              tailoring: message.tailoring,
              ...(renamed ? { name: message.name } : {}),
            });
            if (renamed) syncOthers();
            break;
          }
          case "record":
            reportRecord(message);
            break;
          case "bell":
            reportBell(message.left, true);
            break;
          case "pet":
          case "item":
            reportReward(message.item);
            break;
          case "fishFx": {
            const peer = remotes.current.get(message.id);
            if (!peer || message.id === myId.current) break;
            const now = Date.now();
            if (message.phase === "cast" && Number.isInteger(message.wait) && Number.isInteger(message.window)
              && message.wait >= 0 && message.wait <= 14_000 && message.window >= 100 && message.window <= 4000) {
              const biteAt = now + message.wait;
              peer.rod = {
                x: peer.x, z: peer.z,
                cue: { ...IDLE_ROD, target: message.target && Number.isFinite(message.target.x) && Number.isFinite(message.target.z) ? message.target : undefined, castAt: message.resumed ? now - 1000 : now, biteAt, endAt: biteAt + message.window },
              };
            } else if (message.phase === "reel" && peer.rod) {
              peer.rod = { ...peer.rod, cue: { ...peer.rod.cue, reelAt: now } };
            } else if (message.phase === "stop") {
              delete peer.rod;
            }
            break;
          }
          case "musicbox":
            reportMusicBoxReply(message);
            break;
          case "cave":
            reportCaveReply(message);
            break;
          case "lift": {
            const previous = lift.current?.trip;
            const next = message.lift;
            if (lift.current && previous && (next.startedAt > previous.startedAt ||
              (next.startedAt === previous.startedAt && (next.nextAt ?? 0) > (previous.nextAt ?? 0)))) {
              lift.current.trip = next;
            }
            break;
          }
          case "ball": {
            const { t: _t, by, ...state } = message;
            ballNews.current.push({ state, age: 0, fromMe: by !== undefined && by === myId.current });
            break;
          }
          case "join":
            if (message.p.id !== myId.current) {
              remotes.current.set(message.p.id, message.p);
              syncOthers();
            }
            break;
          case "leave":
            remotes.current.delete(message.id);
            syncOthers();
            break;
          case "moves":
            for (const p of message.ps) {
              if (p.id === myId.current) continue;
              p.rod = remotes.current.get(p.id)?.rod;
              remotes.current.set(p.id, p);
            }
            break;
          case "online":
            setInfo((prev) => ({
              ...prev,
              online: message.n,
              regionCounts: message.regions ?? prev.regionCounts,
            }));
            break;
        }
      };

      socket.onclose = (event) => {
        // Closed by cleanup: the next effect run owns the shared refs by now.
        // (Clearing them here used to null out the *new* socket, so it was
        // never sent positions and never closed on the next hop — a leaked
        // connection that the server kept counting as a player.)
        clearInterval(heartbeat);
        if (disposed) return;
        live = null;
        socketRef.current = null;
        myId.current = null;
        remotes.current.clear();
        lift.current = null;
        ballNews.current = [];
        if (event.code === CLOSE_FULL) {
          if (event.reason === REPLACED_REASON) {
            reportReplaced();
            return;
          }
          setInfo({ status: "full", channel: null, online: 0, others: [], regionCounts: {} });
          return;
        }
        setInfo({ status: "offline", channel: null, online: 0, others: [], regionCounts: {} });
        retryTimer = setTimeout(connect, retryMs);
        retryMs = Math.min(retryMs * 2, MAX_RETRY_MS);
      };
    };

    const refresh = () => {
      if (!document.hidden && live?.readyState === WebSocket.OPEN) live.send(encodeClientMessage({ t: "ping" }));
    };
    document.addEventListener("visibilitychange", refresh);
    connect();
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      disposed = true;
      abort.abort();
      clearTimeout(retryTimer);
      clearInterval(heartbeat);
      live?.close();
      if (socketRef.current === live) socketRef.current = null;
      myId.current = null;
      remotes.current.clear();
      lift.current = null;
      ballNews.current = [];
    };
  }, [name, region, signedIn, syncOthers]);

  /** Report my position; throttled to 10/s and skipped when nothing changed. */
  const sendPosition = useCallback(
    (x: number, y: number, z: number, h: number, m: number | null, e: EmoteId | null, contactChanged = false, ride?: number) => {
      const socket = socketRef.current;
      if (!socket || socket.readyState !== WebSocket.OPEN || !myId.current) return;
      const frame = encodeMove.current?.(x, y, z, h, m, e, contactChanged, ride);
      if (frame) socket.send(frame);
    },
    [],
  );

  /** Send on the live socket, once the server has seated me; false if there's none to send on. */
  const send = useCallback((message: ClientMessage) => {
    const socket = socketRef.current;
    if (socket?.readyState !== WebSocket.OPEN || !myId.current) return false;
    socket.send(encodeClientMessage(message));
    return true;
  }, []);

  const reportGuestAction = useCallback((kind: Extract<ClientMessage, { t: "guestAction" }>["kind"], detail: string) => {
    if (guestActivitySocket.current === socketRef.current) send({ t: "guestAction", kind, detail });
  }, [send]);

  /** Tell the channel I rang the bell at night. */
  const sendFishingFx = useCallback(
    (packet: FishingFx) => {
      if (region !== "hall" || !supportsFishFx.current) return false;
      return send(packet);
    },
    [send, region],
  );
  const sendBell = useCallback(() => send({ t: "bell" }), [send]);

  /** Tell the server the whale sang for me (members get their pet from it). */
  const sendWhale = useCallback(() => send({ t: "whale" }), [send]);

  /** The ball news since the last call (the scene calls this every frame). */
  const takeBallNews = useCallback(() => {
    const news = ballNews.current;
    if (news.length === 0) return NO_NEWS;
    ballNews.current = [];
    return news;
  }, []);

  /** Tell the channel I kicked a ball, or where the ball I kicked came to rest. */
  const sendBall = useCallback(
    (ball: BallState) => {
      const r = (n: number) => +n.toFixed(2);
      return send({ t: "ball", i: ball.i, x: r(ball.x), y: r(ball.y), z: r(ball.z), vx: r(ball.vx), vy: r(ball.vy), vz: r(ball.vz) });
    },
    [send],
  );

  /** Tell the server I took the cave's necklace (members get it from that); false while offline. */
  const sendCave = useCallback(() => send({ t: "cave" }), [send]);

  const sendMusicBox = useCallback(() => {
    if (region !== "musicbox" || !myId.current) return "offline";
    if (serverVersion.current < 3) return "unsupported";
    return send({ t: "musicbox" }) ? "sent" : "offline";
  }, [region, send]);

  return { remotes, lift, takeBallNews, info, reportGuestAction, sendFishingFx, sendPosition, sendBell, sendBall, sendWhale, sendCave, sendMusicBox };
}
