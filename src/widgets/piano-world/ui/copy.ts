import type { LoungeStyle } from "../audio/lounge-band";
import type { ChordCardKey } from "../engine/chord-cards";
import type { EmoteId, InteractableId } from "../engine/interactables";
import type { Melody } from "../engine/melodies";
import type { WarpStoneId } from "../engine/island";
import type { RegionId } from "../engine/regions";

/** All user-facing text for the piano world, resolved by the page from i18n. */
export interface PianoWorldCopy {
  // identity
  nameLabel: string;
  nameReroll: string;
  nameAdjectives: string[];
  nameNouns: string[];
  // places
  regions: Record<RegionId, string>;
  /** the line under a place's name as you arrive (the cave and the music box write their own) */
  regionArrive: Partial<Record<RegionId, string>>;
  // emotes & interactables
  emotes: Record<EmoteId, string>;
  interact: Record<InteractableId, string>;
  catReactions: string[];
  /** the third pet: the cat sets off to show you its spot */
  catLeads: string;
  teacherTips: string[];
  cards: Record<ChordCardKey, string>;
  cardTitle: string;
  cardPlay: string;
  close: string;
  wishTitle: string;
  wishSend: string;
  wishSent: string;
  /** "{style}" is filled in: what the lounge band switched to */
  jukeboxStyle: string;
  /** the band is silent (sound off): the style is queued for when it plays */
  jukeboxStyleQuiet: string;
  loungeStyles: Record<LoungeStyle, string>;
  // melody game
  melodies: Record<Melody["key"], string>;
  melodyNext: string;
  /** "{jump}" marks the jump control (Space, or the on-screen button on touch) */
  melodyHint: string;
  melodyDone: string;
  melodyNextSong: string;
  // hidden course
  courseTitle: string;
  courseHint: string;
  nightTitle: string;
  courseRankingTitle: string;
  courseRankingEmpty: string;
  /** "{rank}" is replaced */
  courseRankSaved: string;
  courseRankMember: string;
  courseRankGuest: string;
  nightHint: string;
  ruinsTitle: string;
  ruinsHint: string;
  // the dream sea
  dreamTitle: string;
  dreamHint: string;
  dreamReady: string;
  /** "{note}" is filled in */
  dreamNote: string;
  whaleSings: string;
  whalePending: string;
  whaleOffline: string;
  whaleUnconfirmed: string;
  whaleOwned: string;
  /** the cave of sleeping stars: coming in without the cosmic crown, and with it */
  caveDark: string;
  caveLit: string;
  caveRest: string;
  necklaceTitle: string;
  necklaceFound: string;
  necklaceGuestNote: string;
  /** the server turned a member's claim down (teleported, skipped the bridge…) */
  necklaceRefused: string;
  /** the dreaming statue opens its eyes (you sat out its dream) */
  statueWakes: string;
  /** inside the music box: the line under its name as you arrive, and the tune remembered */
  musicBoxArrive: string;
  musicBoxDone: string;
  broochTitle: string;
  broochFound: string;
  broochUnconfirmed: string;
  broochUpdate: string;
  courseBest: string;
  courseDone: string;
  /** the night course's finish: its crown is the cosmic one */
  nightDone: string;
  // warp stones
  warpStones: Record<WarpStoneId, string>;
  warpTitle: string;
  warpUse: string;
  /** "{name}" is filled in */
  warpWoke: string;
  warpHere: string;
  // the sky island
  skyFound: string;
  warpAsleep: string;
  // sound & presence status
  soundOff: string;
  soundLoading: string;
  soundOn: string;
  /** over the world while its first frame is being drawn */
  worldDrawing: string;
  /** "{channel}" is filled in */
  channel: string;
  /** "{count}" is filled in */
  online: string;
  connecting: string;
  full: string;
  offline: string;
}
