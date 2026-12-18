import { bffClient } from "@/shared/api";
import { readStored, writeStored } from "@/shared/lib/storage";

type Life = { generation: number; down: boolean };
const endpoint = "harbor/me/defeat";

async function readLife() {
  return bffClient.get(endpoint, { cache: "no-store", retry: 0, timeout: 5000 }).json<Life>();
}

function report(generation: number, event: "FALL" | "RETURN") {
  // The page and even the world socket may disappear on the same frame as the hit.
  return bffClient.post(endpoint, { json: { generation, event }, keepalive: true, retry: 0 }).json<Life>();
}

export type HuntRecovery = Awaited<ReturnType<typeof openHuntRecovery>>;

/** One controller per world visit, shared by both fields, independent of character refetches. */
export async function openHuntRecovery(owner: string, refreshWallet?: (owner: string) => void) {
  const key = `world.defeat.${owner}`;
  const server = await readLife().catch(() => null);
  const stored = readStored<unknown>(key, null);
  const local = typeof stored === "number" && Number.isSafeInteger(stored) && stored >= 0 ? stored : null;
  let generation = server?.generation ?? local;
  // A newer server generation means the previous stone/return committed before the page closed.
  const needsVillage = !!server?.down || stored === "unconfirmed" || (local !== null && local === generation);
  let fallen = needsVillage;
  let saving: Promise<Life | null> | undefined;
  let returning: Promise<void> | undefined;

  function clear(expected: number) {
    const marker = readStored<unknown>(key, null);
    if (marker === expected || marker === "unconfirmed") writeStored(key, null);
  }

  async function saveFall() {
    if (returning) await returning;
    if (generation === null) generation = (await readLife()).generation;
    if (!fallen) return null;
    writeStored(key, generation);
    return report(generation, "FALL");
  }

  async function confirmArrival() {
    try {
      const current = generation ?? (await readLife()).generation;
      // Pin an unconfirmed marker before sending. A lost receipt must not debit the next life.
      if (readStored<unknown>(key, null) === "unconfirmed") writeStored(key, current);
      const saved = await report(current, "RETURN");
      generation = saved.generation;
      if (!fallen && generation > current) clear(current);
    } catch {
      // The server may have committed before the connection failed. Re-read its generation
      // on the next fall rather than guessing and losing the next stone or village return.
      generation = null;
    } finally {
      // The server can commit even if the reply is lost. Refresh every open wallet view.
      refreshWallet?.(owner);
    }
  }

  return {
    needsVillage,
    fall() {
      if (fallen) return;
      fallen = true;
      // Synchronous first, before the 0.85 s fall or any await. Covers an immediate reload.
      if (returning || generation === null) writeStored(key, "unconfirmed");
      saving = saveFall().catch(() => null);
    },
    async useStone(consume: (lifeId: string) => Promise<boolean>) {
      if (!fallen) return false;
      const life = (await saving) ?? await saveFall();
      if (!fallen || !life?.down || life.generation !== generation) return false;
      if (!await consume(String(life.generation))) return false;
      clear(life.generation);
      generation = life.generation + 1;
      fallen = false;
      saving = undefined;
      return true;
    },
    async arrivedInVillage() {
      if (!fallen) return;
      fallen = false;
      saving = undefined;
      returning = confirmArrival();
      await returning;
      returning = undefined;
    },
  };
}
