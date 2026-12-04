import { HTTPError } from "ky";
import { bffClient } from "@/shared/api";
import { EMPTY_TAILOR_LOOK } from "@/entities/character";
import {
  applyFishing,
  readFishingLedger,
  type FishingAction,
  type FishingChange,
} from "./neon-fishing";

const CHANGE_EVENT = "kordi-harbor-update";
export function subscribeHarbor(owner: string, refresh: () => void) {
  const handleLocal = (event: Event) => { if ((event as CustomEvent<string>).detail === owner) refresh(); };
  const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(CHANGE_EVENT) : null;
  if (channel) channel.onmessage = ({ data }) => { if (data === owner) refresh(); };
  window.addEventListener(CHANGE_EVENT, handleLocal);
  return () => { channel?.close(); window.removeEventListener(CHANGE_EVENT, handleLocal); };
}
function notifyHarbor(owner: string) {
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: owner }));
  if (typeof BroadcastChannel !== "undefined") {
    const channel = new BroadcastChannel(CHANGE_EVENT);
    channel.postMessage(owner);
    channel.close();
  }
}

const DATABASE = "kordi-neon-fishing-v1";
const STORE = "ledgers";

/** The API derives time, species, payout and ownership from the authenticated account. */
async function accountTransaction(owner: string, action?: FishingAction): Promise<FishingChange> {
  const endpoint = "harbor/me";
  let request;
  if (!action) request = bffClient.get(endpoint, { cache: "no-store" });
  else {
    const command = action.type === "cast" || action.type === "reel"
      ? { type: action.type, site: action.site, id: action.id }
      : action;
    request = bffClient.post(endpoint, { json: command, retry: 0 });
  }
  const { ledger, receipt, serverTime } = await request.json<FishingChange & { serverTime: number }>();
  const normalized = readFishingLedger(ledger);
  normalized.wardrobe.look = { ...EMPTY_TAILOR_LOOK, ...normalized.wardrobe.look };
  // The countdown uses the browser clock. The server judges the reel on its own clock.
  if (normalized.cast) {
    const offset = Date.now() - serverTime;
    normalized.cast = { ...normalized.cast, bite: normalized.cast.bite + offset, end: normalized.cast.end + offset };
  }
  if (action && receipt) notifyHarbor(owner);
  return { ledger: normalized, receipt };
}

export async function fishingTransaction(owner: string, action?: FishingAction): Promise<FishingChange> {
  if (!owner.startsWith("member:")) return localFishingTransaction(owner, action);
  try {
    return await accountTransaction(owner, action);
  } catch (error) {
    // The browser may be deployed before the server image. Preserve the previous wallet on that image.
    if (!(error instanceof HTTPError) || ![404, 405].includes(error.response.status)) throw error;
    const change = await localFishingTransaction(owner, action);
    return { ...change, ledger: { ...change.ledger, deviceOnly: true } };
  }
}

/** Pre-account inventories have no server receipt. Keep the original on its owner’s device. */
export async function previousDeviceLedger(owner: string) {
  const { ledger } = await localFishingTransaction(owner);
  return ledger.coins || ledger.upgraded || ledger.dispatchPaid || ledger.wardrobe.owned.length ||
    Object.values(ledger.basket).some((count) => count > 0) ? ledger : null;
}

/** IndexedDB serializes writes even across windows; receipts resolve only after commit. */
function localFishingTransaction(owner: string, action?: FishingAction): Promise<FishingChange> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DATABASE, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(STORE, action ? "readwrite" : "readonly");
      const store = tx.objectStore(STORE);
      const get = store.get(owner);
      let change: FishingChange;
      let changed = false;
      get.onsuccess = () => {
        const ledger = readFishingLedger(get.result);
        change = action ? applyFishing(ledger, action) : { ledger, receipt: null };
        changed = Boolean(action && change.ledger !== ledger);
        if (changed) store.put(change.ledger, owner);
      };
      tx.oncomplete = () => {
        db.close();
        if (changed) notifyHarbor(owner);
        resolve(change);
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}
