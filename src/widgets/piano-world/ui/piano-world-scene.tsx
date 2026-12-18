"use client";

import { isHuntingField } from "../engine/hunting-field";
import { fishingSite } from "../engine/neon-stops";
import { fishingTransaction, refreshHarbor } from "../lib/neon-fishing-store";
import type { Fish } from "../lib/neon-fishing";

import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CATCH_SHOW_MS, IDLE_ROD, type FishingMotion, type RodAction } from "@/entities/character";
import { Vector3 } from "three";
import { useLocale, useTranslations } from "next-intl";
import { openHuntRecovery, type HuntRecovery } from "./meadow/hunt-recovery";
import { createMemberSession, useHuntStats } from "./meadow/use-hunt-stats";
import { CASE_H, SPAWN } from "../engine/layout";
import type { NeonRelayEvent } from "../engine/neon-relay";
import { KeepGuide } from "./citadel/keep-guide";
import { NeonMap, NeonMapButton } from "./neon-district";
import type { FishingAim } from "./neon-fishing/aim";
import { Canvas } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { DEFAULT_APPEARANCE, characterQueries, equippedHeadwear, equippedWeapon, type Appearance, type MyCharacter, type RewardId } from "@/entities/character";
import { useLocalStorage } from "@/shared/lib/react/use-local-storage";
import { useSidebar } from "@/shared/ui/sidebar";
import { cn } from "@/shared/lib/utils";
import type { PianoWorldCopy } from "./copy";
import { EMOTES } from "../engine/interactables";
import { WARP_STONES, warpArrival, type WarpStoneId } from "../engine/island";
import { REGIONS, type RegionDef, type RegionFeature, type RegionId } from "../engine/regions";
import { useCourseRun } from "./hooks/use-course-run";
import { useEmote } from "./hooks/use-emote";
import { useInteractions } from "./hooks/use-interactions";
import { useMelodyGame } from "./hooks/use-melody-game";
import { readRegionLink, resolveRegionLink, useRegionTravel, type Destination } from "./hooks/use-region-travel";
import { VenueGuide } from "./venue-guide";
import { useWorldAudio } from "../audio/use-world-audio";
import { changedOutfitSlots, guestHat, guestOutfit } from "./hooks/guest-outfit";
import { AppearanceMirror } from "@/features/character-customize";
import { useWorldHarbor } from "./hooks/use-harbor-ledger";
import { WorldInventory } from "./hud/world-inventory";
import { WorldShortcuts } from "./hud/world-shortcuts";
import { supportsMouseOrbit } from "./hooks/use-touch-camera";
import { useWorldControls } from "./hooks/use-world-controls";
import type { CaveReplyMessage, CourseRecordMessage, MusicBoxReplyMessage } from "../net/protocol";
import { useWorldPresence } from "../net/use-world-presence";
import { useWarpStones } from "./hooks/use-warp-stones";
import { useAdaptiveQuality } from "./hooks/use-adaptive-quality";
import { useSkyEvents } from "./hooks/use-sky-events";
import { useDreamEvents } from "./hooks/use-dream-events";
import { useCaveEvents } from "./hooks/use-cave-events";
import { useMusicBoxEvents } from "./hooks/use-musicbox-events";
import type { WorldFeedback } from "./hooks/world-feedback";
import { CourseSelector } from "./hud/course-selector";
import { ItemNotice } from "./hud/item-notice";
import { useItemNotices } from "./hooks/use-item-notices";
import hud from "./hud/course-hud.module.css";
import menu from "./hud/world-menu.module.css";
import { PlaceBanner, usePlaceBanner } from "./hud/place-banner";
import { LOST_NOTES } from "../engine/dream-sea";
import { quality } from "./quality";
import { CourseCard, DreamCard, MelodyCard } from "./hud/progress-cards";
import { EmoteBar, InteractPrompt, SpeechBubble, WarpPrompt } from "./hud/interaction-hud";
import { NoteDisplay, StatusStack } from "./hud/status";
import { TouchControls } from "./hud/touch-controls";
import { WorldReplaced } from "./world-replaced";
import { WorldLoading } from "./hud/world-loading";
import { FrameProbe } from "./frame/frame-probe";
import { PerformancePanel } from "./hud/performance-panel";
import { useWorldMetrics } from "./hooks/use-world-metrics";
import { FirstFrames } from "./first-frames";
import { ChordCardPanel, MeadowLoginPanel, WarpPanel, WishPanel } from "./interaction-panels";
import { Conversation } from "./yeoul/conversation";
import { World, type WorldDisplay, type WorldEvents } from "./world";
import { rememberGuestName } from "./hooks/guest-name";

const NeonFishingPanel = lazy(() => import("./neon-fishing/panel").then(({ NeonFishingPanel }) => ({ default: NeonFishingPanel })));
const HuntHud = lazy(() => import("./meadow/hunt-hud").then(({ HuntHud }) => ({ default: HuntHud })));
const VillageShop = lazy(() => import("./yeoul/village-shop"));
const LiveTailorShop = lazy(() => import("./tailor-shop").then(({ LiveTailorShop }) => ({ default: LiveTailorShop })));

/** stable while a member's character loads, so the memoized display doesn't churn */
const NO_REWARDS: readonly RewardId[] = [];

interface PianoWorldProps {
  owner: string;
  copy: PianoWorldCopy;
  playerName: string;
  isGuest: boolean;
}

export default function PianoWorldScene(props: PianoWorldProps) {
  // A takeover unmounts the scene and its controls. Re-entry uses the last region in this tab.
  const [link, setLink] = useState<ReturnType<typeof readRegionLink> | null>(readRegionLink);
  if (!link) return <WorldReplaced onRejoin={() => setLink(readRegionLink())} />;
  return <WorldVisit key={props.owner} {...props} link={link} onReplaced={() => setLink(null)} />;
}

function WorldVisit({ link, ...props }: PianoWorldProps & {
  link: ReturnType<typeof readRegionLink>;
  onReplaced: () => void;
}) {
  const { data: character, isLoading } = useQuery({ ...characterQueries.me(), enabled: !props.isGuest });
  const { isGuest, owner } = props;
  const [recovery, setRecovery] = useState<HuntRecovery>();
  useEffect(() => {
    if (isGuest) return;
    let current = true;
    void openHuntRecovery(owner, refreshHarbor).then(value => { if (current) setRecovery(value); });
    return () => { current = false; };
  }, [isGuest, owner]);
  const needsCourseClear = !link.visit && (link.region !== "clouds" && !!REGIONS[link.region].course);
  if (!isGuest && (!recovery || ((needsCourseClear || isHuntingField(link.region)) && isLoading))) {
    return <WorldLoading drawing label={props.copy.worldDrawing} />;
  }
  const initialEntry = resolveRegionLink(link, isGuest ? null : character?.unlocked ?? NO_REWARDS, recovery?.needsVillage);
  return <WorldScene {...props} character={character} recovery={recovery} initialEntry={initialEntry} />;
}

/**
 * Kordi's piano world: walk the keys, hop between regions through portals,
 * play with what's around and see who else is here. This component only
 * composes — state lives in the ui/hooks/ hooks, the simulation in <World>, the
 * overlay in hud/.
 */
function WorldScene({ owner, copy, playerName, isGuest, character, recovery, initialEntry, onReplaced }: PianoWorldProps & {
  onReplaced: () => void;
  character?: MyCharacter;
  recovery?: HuntRecovery;
  initialEntry: ReturnType<typeof resolveRegionLink>;
}) {
  // the world renders on the client only (ssr: false), so storage is there on first render
  const [name] = useState(() => (isGuest ? rememberGuestName(playerName) : playerName));
  const tNeon = useTranslations("neonDistrict");
  const [playerPos] = useState(() => new Vector3(SPAWN.x, CASE_H, SPAWN.z));
  const [moving, setMoving] = useState(false);
  const adaptive = useAdaptiveQuality();
  const { metrics, performanceOpen, togglePerformance } = useWorldMetrics();
  const [celebrate, setCelebrate] = useState(0);
  const bumpCelebrate = useCallback(() => setCelebrate((n) => n + 1), []);

  const { region, regionRef, arrival, fading, travel, warp } = useRegionTravel(initialEntry);
  const { awake, wake } = useWarpStones(!isGuest);
  const english = useLocale() === "en";
  const weapon = equippedWeapon(character?.weapons);
  const encounter = useMemo(() => isHuntingField(region.id) && recovery
    ? createMemberSession(owner, region.id, recovery) : undefined, [owner, region.id, recovery]);
  useEffect(() => {
    // Settle the wallet only once the village has replaced the hunting URL.
    if (region.id === "yeoul") void recovery?.arrivedInVillage();
  }, [region.id, recovery]);
  const hunt = weapon ? encounter : undefined;
  useHuntStats(owner, hunt, weapon);
  const [warpAwakening, setWarpAwakening] = useState<WorldDisplay["warpAwakening"]>();
  const { banner, show: showBanner } = usePlaceBanner();
  /** the warp stone in reach, if any (the island only) */
  const [warpNearby, setWarpNearbyState] = useState<WarpStoneId | null>(null);
  /** the melody card only shows on the keyboard plaza */
  const [nearKeys, setNearKeys] = useState(true);
  /** the place whose scene has actually reached the screen (shaders compiled, first frame drawn) */
  const [drawnRegion, setDrawnRegion] = useState<RegionId | null>(null);
  /** the named place you're in on the island (shown as a banner on arrival) */
  const warpNearbyRef = useRef<WarpStoneId | null>(null);
  const melody = useMelodyGame(bumpCelebrate);
  const course = useCourseRun(bumpCelebrate, region.course?.id, !isGuest);
  const { emote, play: playEmote, cancel: cancelEmote, toggle: toggleEmote } = useEmote();
  const queryClient = useQueryClient();
  const handleRecord = useCallback(
    (record: CourseRecordMessage) => {
      // a first finish unlocks the crown and the server puts it on: refresh my look
      if (record.reward) void queryClient.invalidateQueries({ queryKey: characterQueries.me().queryKey });
    },
    [queryClient],
  );

  const { advance } = melody;
  const onStep = useCallback(
    (midi: number) => {
      if (regionRef.current.feature === "melody") advance(midi);
    },
    [advance, regionRef],
  );
  const audio = useWorldAudio(regionRef, onStep);
  const { handleStep, footstep, handleRemoteStep, handleCatStep, handleBallNote, voice } = audio;
  const { startAudio, isOn, chime, switchInstrument, silence, warpEffect, dragonEffect, towerBell, progression, syncMusic } =
    audio;
  // the region's background music follows the region and whether sound is on
  useEffect(() => {
    syncMusic(region.music);
  }, [syncMusic, region.music, audio.audio]);
  const audioApi = useMemo(() => ({ startAudio, isOn, chime }), [startAudio, isOn, chime]);
  const interactions = useInteractions(copy, audioApi, bumpCelebrate, initialEntry.loginTarget ? { kind: "meadowLogin", destination: initialEntry.loginTarget } : null);
  const { interact, nearbyRef, panelRef, setPanel, setNearby, say, reset: resetInteractions } = interactions;

  const harbor = useWorldHarbor(owner);
  const tailoring = harbor?.look;

  /** how each region's events answer the player (sounds, a line, confetti) */
  const feedback = useMemo<WorldFeedback>(
    () => ({ copy, audio: { voice, progression, towerBell, warpEffect }, say, celebrate: bumpCelebrate }),
    [copy, voice, progression, towerBell, warpEffect, say, bumpCelebrate],
  );
  const sky = useSkyEvents(feedback);

  /** the cave's answer handler (the cave's hook needs presence first, so it's wired in below) */
  const caveReplyRef = useRef<(reply: CaveReplyMessage) => void>(() => {});
  const musicBoxReplyRef = useRef<(reply: MusicBoxReplyMessage) => void>(() => {});
  /** The server gave me a reward item (members: the whale, the necklace): fetch my look, which now has it on. */
  const handleReward = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: characterQueries.me().queryKey }, { cancelRefetch: false });
  }, [queryClient]);
  const {
    remotes,
    lift,
    takeBallNews,
    info: presenceInfo,
    sendPosition,
    sendBell,
    sendBall,
    sendWhale,
    sendCave,
    sendMusicBox,
    reportGuestAction,
    sendFishingFx,
  } = useWorldPresence(name, region.id, !isGuest, {
    onReplaced,
    onRecord: handleRecord,
    onBell: sky.handleRemoteBell,
    onReward: (item) => {
      if (item === "musicbox-brooch") {
        musicBoxReplyRef.current({ t: "musicbox", ok: true, reason: "granted", retry: false });
      } else {
        if (item === "gold-necklace") {
          caveReplyRef.current({ t: "cave", ok: true, reason: "ok", retry: false });
        }
        handleReward();
      }
    },
    onCaveReply: (reply) => caveReplyRef.current(reply),
    onMusicBoxReply: (reply) => musicBoxReplyRef.current(reply),
  });

  /** I rang the bell: by day one stroke; at night midnight's twelve, and the channel hears it too. */
  const { ring } = sky;
  const handleBell = useCallback(
    (midnight: boolean, opened: boolean) => {
      if (!midnight || opened) ring(opened);
      if (midnight) sendBell();
    },
    [ring, sendBell],
  );

  const openWarp = useCallback(() => {
    const from = warpNearbyRef.current;
    if (from) setPanel({ kind: "warp", from });
  }, [setPanel]);

  /** Reaching a stone wakes it the first time. */
  const handleWarpNearby = useCallback(
    (id: WarpStoneId | null) => {
      warpNearbyRef.current = id;
      setWarpNearbyState(id);
      if (id && wake(id)) {
        reportGuestAction("wake", id);
        warpEffect("wake");
        if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
          setWarpAwakening({ id, startedAt: performance.now() });
        }
      }
    },
    [wake, warpEffect, reportGuestAction],
  );

  const warpTo = useCallback(
    (to: WarpStoneId) => {
      const stone = WARP_STONES.find((s) => s.id === to);
      setPanel(null);
      if (!stone) return;
      silence();
      warpEffect("depart");
      warp(warpArrival(stone), () => {
        reportGuestAction("warp", to);
        warpEffect("arrive");
      });
    },
    [setPanel, silence, warp, warpEffect, reportGuestAction],
  );

  const { isMobile, openMobile } = useSidebar();
  const menuOpen = isMobile && openMobile;
  const [stagesOpen, setStagesOpen] = useState(false);
  const fishingCopy = useTranslations("neonFishing");
  const a11y = useTranslations("a11y");
  const fishing = useRef<FishingMotion>({ ...IDLE_ROD, distance: 2.88, waterY: -0.19, reduced: false });
  const [stowing, setStowing] = useState(false);
  function closePanel() {
    const current = panelRef.current;
    if (!current) return false;
    const site = current.kind === "neonMarket" && fishingSite(current.stop);
    const { lineId, pendingReelAt, reelAt } = fishing.current;
    if (site && lineId && !pendingReelAt && !reelAt) {
      // Queue behind an in-flight cast before a reopened panel reads the ledger.
      setStowing(true);
      void fishingTransaction(owner, { type: "retract", site, id: lineId, at: Date.now() })
        .catch(() => say(fishingCopy("error")))
        .finally(() => setStowing(false));
    }
    setPanel(null);
    return true;
  }
  const [fishingReady, setFishingReady] = useState(false);
  const { input, containerRef, visible, takeJump, moveStick, pressJump, inventoryOpen, changeInventory, inventoryReturnFocus } = useWorldControls({
    panelOpen: interactions.panel !== null,
    allowPanelMovement: fishingReady && !isMobile,
    suspended: menuOpen || stagesOpen,
    onGesture: startAudio,
    onTogglePerformance: togglePerformance,
    onInteract: () => {
      if (panelRef.current) return false;
      if (nearbyRef.current) {
        interact(nearbyRef.current);
        return true;
      }
      if (warpNearbyRef.current) {
        openWarp();
        return true;
      }
      return false;
    },
    onEmote: (index) => playEmote(EMOTES[index]),
    onEscape: closePanel,
  });

  const { handlePlatform: handleCoursePlatform, enter: enterCourse } = course;
  const rewards = isGuest ? course.localRewards : (character?.unlocked ?? NO_REWARDS);
  const memberAppearance = character?.appearance;
  const inCave = region.feature === "cave";
  const [guestChoices, setGuestChoices] = useLocalStorage<Partial<Appearance> | null>("world.guest-outfit", null);
  const wornGuestHat = guestHat(guestChoices, rewards, inCave);
  const cosmicCrown = equippedHeadwear(isGuest ? wornGuestHat : memberAppearance?.hat, tailoring) === "star-crown";

  const online = presenceInfo.status === "online";
  const { others } = presenceInfo;
  const presence = useMemo(
    () => ({ online, remotes, others, lift, sendPosition, takeBallNews, sendBall }),
    [online, remotes, others, lift, sendPosition, takeBallNews, sendBall],
  );
  /** Region events can use the same transition as physical portals. */
  const portalRef = useRef<(to: RegionId, preserveBanner?: boolean) => void>(() => {});
  const exitCave = useCallback(() => {
    if (regionRef.current.feature === "cave") portalRef.current("hall", true);
  }, [regionRef]);
  const cave = useCaveEvents(feedback, {
    isGuest, inCave, online, cosmicCrown, rewards, sendCave, showBanner, onCollected: exitCave,
  });
  const { handleReply: handleCaveReply } = cave;
  useEffect(() => {
    caveReplyRef.current = handleCaveReply;
  }, [handleCaveReply]);
  const carryHome = useCallback(() => {
    if (regionRef.current.feature === "dream") portalRef.current("hall");
  }, [regionRef]);
  const dream = useDreamEvents(feedback, {
    isGuest, inDream: region.feature === "dream", ownsWhale: rewards.includes("moon-whale"),
    online, sendWhale, refreshCharacter: handleReward, carryHome,
  });
  const equipGuestBrooch = useCallback(() => {
    setGuestChoices({ ...guestChoices, accessory: "musicbox-brooch" });
  }, [guestChoices, setGuestChoices]);
  const musicBox = useMusicBoxEvents(feedback, {
    isGuest, ownsBrooch: rewards.includes("musicbox-brooch"), equipGuestBrooch,
    sendMusicBox, refreshCharacter: handleReward, showBanner,
  });
  const { handleReply: handleMusicBoxReply, guestBrooch } = musicBox;
  useEffect(() => {
    musicBoxReplyRef.current = handleMusicBoxReply;
  }, [handleMusicBoxReply]);

  const { leave: leaveDream, enter: enterDream } = dream;
  const { enter: enterCave } = cave;
  const { enter: enterMusicBox, leave: leaveMusicBox } = musicBox;
  /** what each region's page side does as you come in (the scene's counterpart of the world's frames) */
  const arrivals = useMemo<Partial<Record<RegionFeature, (next: RegionDef) => void>>>(
    () => ({
      course: (next) => {
        if (next.course) enterCourse(next.course);
      },
      dream: enterDream,
      cave: enterCave,
      musicbox: enterMusicBox,
    }),
    [enterCourse, enterDream, enterCave, enterMusicBox],
  );
  const handlePortal = useCallback(
    (to: Destination, preserveBanner = false) => {
      if (isHuntingField(to) && isGuest) {
        setPanel({ kind: "meadowLogin", destination: to });
        return;
      }
      travel(to, rewards, (next) => {
        setStagesOpen(false);
        leaveDream();
        leaveMusicBox();
        // you arrive on your feet (the statue takes you as you sit)
        cancelEmote();
        silence();
        resetInteractions();
        // every place you come to names itself across the screen (the cave and the music box
        // show their own line from their arrival, below, which replaces this one)
        const arrive = copy.regionArrive[next.id];
        if (arrive && !preserveBanner) showBanner(copy.regions[next.id], arrive, "place");
        arrivals[next.feature]?.(next);
        if (isOn()) switchInstrument(next.instrument);
      });
    },
    [
      isGuest,
      setPanel,
      travel,
      rewards,
      leaveDream,
      leaveMusicBox,
      cancelEmote,
      silence,
      resetInteractions,
      copy,
      showBanner,
      arrivals,
      isOn,
      switchInstrument,
    ],
  );
  useEffect(() => {
    portalRef.current = handlePortal;
  }, [handlePortal]);

  /** The cat settled on its spot: a soft two-note mew, for anyone near enough to wonder why. */
  const handleCatSignal = useCallback(() => {
    voice("crystal", 79, 0.45);
    setTimeout(() => voice("crystal", 74, 0.4), 260);
  }, [voice]);

  const handlePlatform = useCallback(
    (index: number | null) => {
      const active = regionRef.current.course;
      if (!active) return;
      handleCoursePlatform(active, index);
    },
    [handleCoursePlatform, regionRef],
  );

  const handleRelay = useCallback((event: NeonRelayEvent) => {
    if (event.kind === "tuned") say(tNeon("tuned", { n: event.station }));
    else {
      say("");
      showBanner(tNeon("onAir"), tNeon("relayComplete"), "treasure");
    }
  }, [say, showBanner, tNeon]);
  const events: WorldEvents = useMemo(
    () => ({
      onStep: handleStep,
      onFootstep: footstep,
      onRemoteStep: handleRemoteStep,
      onCatStep: handleCatStep,
      onBallNote: handleBallNote,
      onPlatform: handlePlatform,
      onPortal: handlePortal,
      onMoving: setMoving,
      onEmoteCancel: cancelEmote,
      onNearby: setNearby,
      onVoice: voice,
      onWarpNearby: handleWarpNearby,
      onNearKeys: setNearKeys,
      onDragon: dragonEffect,
      onBell: handleBell,
      onSky: sky.handleSky,
      onDream: dream.handleDream,
      onCatSignal: handleCatSignal,
      onCave: cave.handleCave,
      onStatueWake: musicBox.wake,
      onMusicBox: musicBox.handleMusicBox,
      onNeonRelay: handleRelay,
    }),
    [
      handleStep,
      footstep,
      handleRemoteStep,
      handleCatStep,
      handleBallNote,
      handlePlatform,
      handlePortal,
      cancelEmote,
      setNearby,
      voice,
      handleWarpNearby,
      dragonEffect,
      handleBell,
      sky.handleSky,
      dream.handleDream,
      handleCatSignal,
      cave.handleCave,
      musicBox.wake,
      musicBox.handleMusicBox,
      handleRelay,
    ],
  );

  const guestWhale = dream.guestWhale;
  const guestNecklace = cave.guestNecklace;
  const guestItems = useMemo(() => {
    const items: RewardId[] = [...course.localRewards];
    if (guestWhale) items.push("moon-whale");
    if (guestNecklace) items.push("gold-necklace");
    if (guestBrooch) items.push("musicbox-brooch");
    return items;
  }, [course.localRewards, guestWhale, guestNecklace, guestBrooch]);
  const appearance = useMemo<Appearance>(() => isGuest
    ? guestOutfit(guestChoices, wornGuestHat, guestItems)
    : (memberAppearance ?? DEFAULT_APPEARANCE), [isGuest, guestChoices, wornGuestHat, guestItems, memberAppearance]);
  const equipGuest = (next: Appearance) => setGuestChoices({ ...guestChoices, ...changedOutfitSlots(appearance, next) });
  const hasNecklace = cave.hasNecklace;

  // Keep the opening tune free of prompts, including the beam over middle C.
  const showMelodyGuide = region.feature === "melody" && melody.melody.key !== "twinkle";
  const target = showMelodyGuide ? melody.target : null;
  const interactionScene = interactions.scene;
  const { dreamFound } = dream;
  const { skyFound } = sky;
  // memoized so a HUD-only re-render doesn't hand the 3D world a new object
  const display = useMemo<WorldDisplay>(
    () => ({
      emote,
      target,
      appearance,
      tailoring,
      rewards,
      interaction: interactionScene,
      celebrate,
      awake,
      warpAwakening,
      skyFound,
      dreamFound,
      hasNecklace,
      cosmicCrown,
    }),
    [emote, target, appearance, tailoring, rewards, interactionScene, celebrate, awake, warpAwakening, skyFound, dreamFound, hasNecklace, cosmicCrown],
  );

  const { panel } = interactions;
  const aim = useRef<FishingAim | null>(null);
  const [catchCard, setCatchCard] = useState<Fish | null>(null);
  useEffect(() => {
    if (!catchCard) return;
    const timer = window.setTimeout(() => setCatchCard(null), CATCH_SHOW_MS);
    return () => window.clearTimeout(timer);
  }, [catchCard]);
  const [hookFish, setHookFish] = useState<Fish | null>(null);
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      fishing.current.reduced = media.matches;
    };
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const updateRod = useCallback(
    (action: RodAction & { preparedFish?: Fish }, fish?: Fish) => {
      setHookFish(fish ?? (action.reelAt ? null : action.preparedFish ?? null));
      setCatchCard(fish ?? null);
      const last = fishing.current;
      const now = Date.now();
      if (action.reelAt && action.reelAt !== last.reelAt) {
        sendFishingFx({ t: "fishFx", phase: "reel" });
      } else if (!action.pendingReelAt && !action.dry && action.castAt && action.endAt > now && action.biteAt !== last.biteAt) {
        const wait = Math.max(0, action.biteAt - now);
        sendFishingFx({ t: "fishFx", phase: "cast", wait, target: action.target, window: Math.max(100, action.endAt - now - wait) });
      } else if (!action.castAt && last.castAt) {
        sendFishingFx({ t: "fishFx", phase: "stop" });
      }
      const castAt = action.reelAt && last.castAt ? last.castAt : action.castAt;
      // Judge the reel at its input time, then play the full lift when the ledger confirms the catch.
      last.catchShownAt = action.caught && last.catchGrip ? now : undefined;
      const tossAt = action.tossAt ?? (last.lineId === action.lineId ? last.tossAt : undefined);
      Object.assign(last, action, { castAt, tossAt, reelInputAt: action.reelInputAt, lineId: action.lineId,
        pendingReelAt: action.pendingReelAt, reelAt: action.reelAt ? now : 0,
        encounter: action.encounter, lureKey: action.lureKey, target: action.target, dry: action.dry, lure: action.lure, lureProfile: action.lureProfile });
    },
    [sendFishingFx],
  );
  const site = panel?.kind === "neonMarket" ? fishingSite(panel.stop) : null;
  const atStream = site === "stream";
  const atWater = site !== null && !stowing;
  const drawing = drawnRegion !== region.id;
  const item = useItemNotices(isGuest ? guestItems : character?.unlocked, harbor?.owned,
    drawing || fading || !visible || menuOpen || stagesOpen || !!panel || !!inventoryOpen);
  return (
    <section
      ref={containerRef}
      data-fishing-world={atWater ? "" : undefined}
      inert={menuOpen}
      tabIndex={0}
      aria-label={copy.regions[region.id]}
      aria-busy={drawing}
      className="relative h-full w-full touch-none select-none overscroll-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring [-webkit-touch-callout:none]"
      // a touch pointerdown is not a user activation on iOS: unlock on the release/click too
      onPointerDown={startAudio}
      onPointerUp={startAudio}
      onTouchEnd={startAudio}
      onClick={startAudio}
    >
      <Canvas
        shadows={quality.shadows ? "percentage" : false}
        dpr={adaptive.dpr}
        frameloop={visible ? "always" : "never"}
        camera={{ position: [0, 12, 18], fov: 45, near: 0.1, far: 150 }}
      >
        {/* frames running slow step the quality ladder down; room to spare steps it back up
            (use-adaptive-quality.ts settles it when it keeps turning). The bounds are a share of
            the screen's refresh rate: drei's default asks for more than 60 fps on a 60 Hz screen
            to step back up, which vsync never gives. Its own flip-flop limit is off: it counts
            every step, so three steps down in a row would end the monitoring */}
        <PerformanceMonitor
          bounds={(refresh) => [refresh * 0.75, refresh * 0.95]}
          onDecline={adaptive.decline}
          onIncline={adaptive.incline}
          flipflops={Infinity}
        />
        <color attach="background" args={[region.theme.background]} />
        <fog attach="fog" args={[region.theme.background, ...(region.island && quality.tier === "minimal" ? [26, 62] as const : region.theme.fog)]} />
        <Suspense fallback={null}>
          <Conversation.Provider value={panel?.kind === "villageShop" ? panel.npc : null}>
            <World
              region={region}
              arrival={arrival}
              hunt={hunt}
              sound={audio.audio !== "off"}
              caughtFish={atWater ? hookFish : null}
              fishing={atWater ? fishing : undefined}
              fishCollection={harbor?.collection}
              streamFishing={atStream}
              fishingAim={atWater ? aim : undefined}
              fishingReady={atWater && fishingReady}
              orbitMode={isMobile || supportsMouseOrbit(region) ? menuOpen || stagesOpen || panel || inventoryOpen || !visible ? "paused" : "active" : "off"}
              playerPos={playerPos}
              input={input}
              takeJump={takeJump}
              presence={presence}
              display={display}
              events={events}
            />
          </Conversation.Provider>
          {visible && !drawing && (
            <FrameProbe metrics={metrics} region={region.id} position={playerPos}
              players={others.length + 1} open={performanceOpen} />
          )}
          <FirstFrames key={region.id} onDrawn={() => setDrawnRegion(region.id)} />
        </Suspense>
      </Canvas>

      {/* Wait for the first painted frame before mounting the HUD. */}
      {!drawing && <>
        {atWater && catchCard && (
          <div data-fishing-catch className="pointer-events-none absolute left-1/2 top-[12%] z-[60] -translate-x-1/2 whitespace-nowrap rounded-full border border-[#e7ca8a] bg-[#182932]/95 px-4 py-1.5 text-center text-sm text-[#ffe1a3] shadow-lg" aria-hidden>
            <strong>{fishingCopy("caught", { fish: fishingCopy(catchCard) })}</strong>
          </div>
        )}
        {performanceOpen && !menuOpen && (
          <PerformancePanel metrics={metrics} region={region.id} regions={copy.regions} onClose={togglePerformance} />
        )}
        {encounter && !weapon && !fading && visible && !menuOpen && !stagesOpen && !inventoryOpen && !panel && (
          <button type="button" className="absolute bottom-24 left-1/2 -translate-x-1/2 rounded-xl bg-stone-950/80 px-4 py-3 text-sm text-amber-100"
            onClick={() => void queryClient.invalidateQueries({ queryKey: characterQueries.me().queryKey })}>
            {english ? "Weapon unavailable · Retry" : "장착 무기를 불러오지 못했어요 · 다시 시도"}
          </button>
        )}
        {hunt && !fading && visible && !menuOpen && !stagesOpen && !inventoryOpen && !panel && (
          <Suspense fallback={null}><HuntHud onReturn={() => handlePortal("yeoul")} session={hunt} english={english} onGesture={startAudio} /></Suspense>
        )}
        <WorldShortcuts moving={moving && !inventoryOpen && !panel}>
          {region.id === "citadel" && <KeepGuide position={playerPos} />}
          {!isMobile && <StatusStack region={region} info={presenceInfo} owner={owner} copy={copy} />}
          {region.id === "neon" ? <NeonMapButton onOpen={() => setPanel({ kind: "neonMap", x: playerPos.x, z: playerPos.z })} /> : null}
          {!atWater && <>
            <EmoteBar hunting={!!hunt} emote={emote} onToggle={toggleEmote} copy={copy} />
            <WorldInventory owner={owner} profile={{ name, appearance, session: hunt }}
              open={inventoryOpen} onOpenChange={changeInventory} returnFocus={inventoryReturnFocus} disabled={panel !== null} closeLabel={copy.close}
              guest={isGuest ? { appearance, unlocked: guestItems, onEquip: equipGuest } : undefined}
            />
          </>}
        </WorldShortcuts>
        {!item && !isMobile && showMelodyGuide && nearKeys ? (
          <MelodyCard melody={melody.melody} progress={melody.progress} copy={copy} />
        ) : null}
        <div className={hud.stack}>
          {region.feature === "course" && <CourseCard run={course.run} copy={copy} action={
            <CourseSelector copy={copy} current={course.run.course} rewards={rewards} open={stagesOpen}
              onOpenChange={setStagesOpen} onSelect={stage => handlePortal({ stage })} />
          } />}
          <div role="status" aria-atomic="true">
            {item && <div key={item} className={cn(menu.surface, hud.reward)}>
              <ItemNotice item={item} guest={isGuest} copy={copy} />
            </div>}
          </div>
        </div>
        {!item && region.feature === "dream" ? <DreamCard found={dream.notes} total={LOST_NOTES.length} songMessage={dream.songMessage} copy={copy} /> : null}
        <PlaceBanner banner={banner} />
        {!panel && <VenueGuide region={region.id} position={playerPos} />}
        <NoteDisplay store={audio.noteStore} />

        <SpeechBubble text={interactions.speech} />
        {panel ? null : interactions.nearby ? (
          <InteractPrompt
            nearby={interactions.nearby}
            onInteract={interact}
            copy={copy}
          />
        ) : warpNearby && region.island ? (
          <WarpPrompt onUse={openWarp} copy={copy} />
        ) : null}
        {panel?.kind === "salonMirror" && <AppearanceMirror tailoring={tailoring}
          guest={isGuest ? { appearance, save: equipGuest } : undefined} onClose={() => setPanel(null)} />}
        {panel?.kind === "neonMap" ? <NeonMap position={panel} onClose={() => setPanel(null)} /> : null}
        <Suspense fallback={<WorldLoading drawing label={a11y("loading")} />}>
          {panel?.kind === "villageShop" && (
            <VillageShop owner={owner} npc={panel.npc} onClose={closePanel} onTuned={interactions.tuned} />
          )}
          {panel?.kind === "tailor" && (
            <LiveTailorShop owner={owner} appearance={appearance} onClose={() => setPanel(null)} />
          )}
          {panel?.kind === "neonMarket" && (!site || !stowing) ? (
            <NeonFishingPanel
              handheld={isMobile}
              suspended={menuOpen}
              onGuestFishing={isGuest ? reportGuestAction : undefined}
              onAimReadyChange={atWater ? setFishingReady : undefined}
              aim={atWater ? aim : undefined}
              onRod={updateRod}
              kind={panel.stop}
              owner={owner}
              onClose={closePanel}
            />
          ) : null}
        </Suspense>
        {panel?.kind === "chordCard" ? (
          <ChordCardPanel
            card={panel.card}
            copy={copy}
            onClose={() => setPanel(null)}
            onPlay={() => interactions.strum(panel.card.midi)}
          />
        ) : null}
        {panel?.kind === "meadowLogin" ? <MeadowLoginPanel destination={panel.destination} onClose={closePanel} /> : null}
        {panel?.kind === "warp" ? (
          <WarpPanel from={panel.from} awake={awake} copy={copy} onClose={() => setPanel(null)} onWarp={warpTo} />
        ) : null}
        {panel?.kind === "wish" ? (
          <WishPanel copy={copy} onClose={() => setPanel(null)} onSend={interactions.sendWish} />
        ) : null}

        {visible && !menuOpen && !stagesOpen && !inventoryOpen && !panel && <TouchControls onMove={moveStick} onJump={pressJump} />}
      </>}

      <WorldLoading drawing={drawing} label={copy.worldDrawing} />

      {/* region transition */}
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-0 bg-background transition-opacity duration-300 motion-reduce:transition-none",
          fading ? "opacity-100" : "opacity-0",
        )}
      />
    </section>
  );
}
