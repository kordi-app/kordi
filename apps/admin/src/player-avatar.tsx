import {
  ACCESSORY_IDS, BODY_IDS, DEFAULT_APPEARANCE, FACE_IDS, HAT_IDS, PET_IDS, TAILOR_STOCK,
} from "@/entities/character/catalog";
import { CharacterPortrait } from "@/features/character-customize";
import type { PlayerDetail } from "./api";

export function PlayerAvatar({ data }: { data: Pick<PlayerDetail, "player" | "appearance" | "equippedFashion"> }) {
  const a = data.appearance;
  const look = data.equippedFashion;
  return <CharacterPortrait
    label={`${data.player.nickname}의 캐릭터 모습`}
    unavailable="이 브라우저에서 3D 캐릭터를 표시할 수 없어요."
    appearance={{
      body: BODY_IDS.find((id) => id === a.body) ?? DEFAULT_APPEARANCE.body,
      hat: HAT_IDS.find((id) => id === a.hat) ?? null,
      face: FACE_IDS.find((id) => id === a.face) ?? DEFAULT_APPEARANCE.face,
      accessory: ACCESSORY_IDS.find((id) => id === a.accessory) ?? null,
      pet: PET_IDS.find((id) => id === a.pet) ?? null,
    }}
    tailoring={{
      garment: TAILOR_STOCK.garment.find((id) => id === look.garment) ?? null,
      headwear: TAILOR_STOCK.headwear.find((id) => id === look.headwear) ?? null,
      trinket: TAILOR_STOCK.trinket.find((id) => id === look.trinket) ?? null,
    }}
  />;
}
