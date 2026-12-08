import { isDrawn, REGIONS, REGION_IDS, type RegionId } from "../../engine/regions";
import type { Fish } from "../../lib/neon-fishing";

/** Library shortcuts. Generated pieces are also accessible in their region's scene tree. */
export const PROPS = {
  keyboard: ["월드 건반", "World keyboard"],
  teacher: ["선생님 NPC", "Teacher NPC"],
  cat: ["피아노 고양이", "Piano cat"],
  chordCard: ["코드 카드 스탠드", "Chord card stand"],
  rod: ["낚싯대", "Fishing rod"],
  noteBall: ["음표 공", "Note ball"],
  target: ["멜로디 안내 빛", "Melody target beam"],
  tower: ["그랜드홀 종탑", "Grand Hall bell tower"],
  bridge: ["실로폰 다리", "Xylophone bridge"],
  falls: ["하프 폭포", "Harp falls"],
  cliffMist: ["폭포 물보라", "Falls spray"],
  drums: ["드럼 계곡", "Drum valley"],
  pipes: ["파이프 숲", "Pipe forest"],
  lamps: ["그랜드홀 가로등", "Grand Hall lamps"],
  greenery: ["그랜드홀 식생과 지형 소품", "Grand Hall vegetation"],
  hallDressing: ["그랜드홀 자연 소품", "Grand Hall dressing"],
  hallLife: ["그랜드홀 생물과 효과", "Grand Hall wildlife"],
  tailor: ["파도실 재단소", "Tailor stall"],
  frontPier: ["피아노 앞바다 선착장", "Piano beach pier"],
  northPier: ["종탑 북쪽 선착장", "North shore pier"],
  warp: ["워프 스톤", "Warp stones"],
  statue: ["꿈꾸는 석상", "Dreaming statue"],
  skyIsland: ["그랜드홀 하늘섬", "Grand Hall sky island"],
  catPaws: ["고양이 발자국", "Cat pawprints"],
  caveWall: ["동굴 환영 벽", "Illusory cave wall"],
  city: ["네온 건물과 간판", "Neon buildings and signs"],
  street: ["네온 거리 소품", "Neon street dressing"],
  market: ["마라의 어시장", "Mara’s fish market"],
  relay: ["네온 배달 거점", "Neon relay stops"],
  neonStage: ["네온 무대", "Neon stage"],
  neonAlley: ["레코드숍 뒷골목·옥상", "Record shop alley and rooftop"],
  neonSequencer: ["네온 발판 시퀀서", "Neon sidewalk sequencer"],
  neonMural: ["네온 픽셀 벽화", "Neon pixel mural"],
  discoBall: ["디스코 볼", "Disco ball"],
  cathedral: ["대성당 창문과 기둥", "Cathedral windows and columns"],
  musicBox: ["오르골 입구 모델", "Music box entrance"],
  lounge: ["재즈 라운지 소품", "Lounge dressing"],
  jukebox: ["주크박스", "Jukebox"],
  dragon: ["폭풍의 신전 용", "Storm Temple dragon"],
  dreamIsles: ["꿈의 바다 섬", "Dream Sea isles"],
  adultWhale: ["꿈의 바다 큰 고래", "Dream Sea whale"],
  Hall_Milepost: ["그랜드홀 길목 표석", "Grand Hall milepost"],
  Cloud_Chimes: ["구름 건반 차임", "Cloud Steps chimes"],
  Night_Orrery: ["밤의 건반 천체 모형", "Night Keys orrery"],
  Ruins_Wingstone: ["폭풍의 신전 날개석", "Storm Temple wingstone"],
  Dream_Coral: ["달고래 바다 산호", "Dream Sea coral"],
  Cave_Geode: ["동굴 결정 암석", "Cave geode"],
  Comb_Relief: ["오르골 빗살 부조", "Music Box comb relief"],
} as const;

export type PropId = keyof typeof PROPS;
export const PROP_IDS = Object.keys(PROPS) as PropId[];

export type LibraryItem = { kind: "character" } | { kind: "pet" } | { kind: "fish"; id: Fish }
  | { kind: "region"; id: RegionId } | { kind: "prop"; id: PropId } | { kind: "portal"; id: string };
export type ModelGroup = "characters" | "creatures" | "props";
export type WorldFolder = RegionId | "common";

/** The folders describe where an asset is used, not how the renderer loads it. */
export const PLACEMENT: Record<PropId, WorldFolder | "characters" | "creatures"> = {
  keyboard: "common", teacher: "characters", cat: "creatures", chordCard: "hall", rod: "common",
  noteBall: "common", target: "common", tower: "hall", bridge: "hall", falls: "hall",
  cliffMist: "hall", drums: "hall", pipes: "hall", lamps: "hall", greenery: "hall",
  hallDressing: "hall", hallLife: "hall", tailor: "hall", frontPier: "hall", northPier: "hall",
  warp: "hall", statue: "hall", skyIsland: "hall", catPaws: "hall", caveWall: "hall",
  city: "neon", street: "neon", market: "neon", relay: "neon", neonStage: "neon",
  neonAlley: "neon", neonSequencer: "neon", neonMural: "neon",
  discoBall: "neon", cathedral: "cathedral", musicBox: "cathedral", lounge: "lounge", jukebox: "lounge",
  dragon: "creatures", dreamIsles: "whale", adultWhale: "creatures",
  Hall_Milepost: "hall", Cloud_Chimes: "clouds", Night_Orrery: "night", Ruins_Wingstone: "ruins",
  Dream_Coral: "whale", Cave_Geode: "cave", Comb_Relief: "musicbox",
};

export const PORTALS = REGION_IDS.flatMap((from) => REGIONS[from].portals.flatMap((portal, index) =>
  isDrawn(portal) ? [{ id: `${from}-${index}`, from, portal }] : [],
));

export const characterModels: readonly LibraryItem[] = [{ kind: "character" }, ...modelsAt("characters")];
export const creatureModels: readonly LibraryItem[] = [{ kind: "pet" }, ...modelsAt("creatures")];
export const worldFolders = ([...REGION_IDS, "common"] as const).filter((folder) =>
  PROP_IDS.some((id) => PLACEMENT[id] === folder) || PORTALS.some((portal) => portal.from === folder));

function modelsAt(placement: (typeof PLACEMENT)[PropId]): LibraryItem[] {
  return PROP_IDS.filter((id) => PLACEMENT[id] === placement).map((id) => ({ kind: "prop", id }));
}

export function worldModels(folder: WorldFolder) {
  const props = modelsAt(folder);
  const portals = PORTALS.filter((portal) => portal.from === folder).map(({ id }): LibraryItem => ({ kind: "portal", id }));
  return { props, portals };
}

export function modelGroup(item: LibraryItem): ModelGroup | null {
  if (item.kind === "region") return null;
  if (item.kind === "character") return "characters";
  if (item.kind === "pet" || item.kind === "fish") return "creatures";
  const placement = item.kind === "prop" ? PLACEMENT[item.id] : null;
  return placement === "characters" || placement === "creatures" ? placement : "props";
}

export function worldFolderFor(item: LibraryItem): WorldFolder {
  if (item.kind === "portal") return PORTALS.find(({ id }) => id === item.id)?.from ?? "hall";
  if (item.kind === "prop") {
    const folder = PLACEMENT[item.id];
    if (folder !== "characters" && folder !== "creatures") return folder;
  }
  return "hall";
}

export const libraryKey = (item: LibraryItem) => "id" in item ? `${item.kind}:${item.id}` : item.kind;
