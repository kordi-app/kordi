import { synchronizeWorld } from "../world-clock";
import { HTTPError } from "ky";
import { bffClient } from "@/shared/api";
import { EMPTY_TAILOR_LOOK, TAILOR_PRICES } from "@/entities/character/catalog";
import {
  applyFishing,
  BAIT_OFFERS,
  REEL_PRICE,
  emptyFishingLedger,
  hasNoteWallet,
  readFishingLedger,
  type FishingAction,
  type FishingChange,
  type FishingLedger,
} from "./neon-fishing";
import { createHarborFeed } from "./harbor-ledger-feed";

const feedFor = createHarborFeed(persist);

export function isHarborPriceConflict(error: unknown) {
  return error instanceof HTTPError && error.response.status === 409;
}

export function subscribeHarbor(owner: string, listener: (ledger: FishingLedger | null) => void) {
  return feedFor(owner).subscribe(listener);
}

export function refreshHarbor(owner: string) {
  feedFor(owner).refreshAfterCommit();
}

export function fishingTransaction(owner: string, action?: FishingAction): Promise<FishingChange> {
  const feed = feedFor(owner);
  return action ? feed.mutate(action) : feed.load();
}

const DATABASE = "kordi-neon-fishing-v1";
const STORE = "ledgers";
// A delayed BFF token renewal or suspended tab is not a prediction of the next reel's transit.
const MAX_TRANSIT_ESTIMATE_MS = 1000;

/** The API derives time, species, payout and ownership from the authenticated account. */
async function accountTransaction(action?: FishingAction) {
  const endpoint = "harbor/me";
  let started = performance.now();
  let request;
  if (!action) request = bffClient.get(endpoint, {
    cache: "no-store",
    hooks: { beforeRequest: [() => { started = performance.now(); }] },
  });
  else {
    const command = action.type === "cast" || action.type === "search" || action.type === "retract" || action.type === "reel"
      ? { type: action.type, site: action.site, id: action.id, ...(action.type === "cast" ? { target: action.target, live: action.live, hunt: action.hunt, useBait: action.useBait } : {}) }
      : action.type === "startTourney" ? { type: action.type, site: action.site }
      : action.type === "claimTourney" ? { type: action.type } : action;
    let quotedPrice: number | undefined;
    if (action.type === "levelUp" || action.type === "buyPotion") quotedPrice = action.quotedPrice;
    if (action.type === "buyFashion") quotedPrice = TAILOR_PRICES[action.item];
    if (action.type === "upgrade") quotedPrice = REEL_PRICE;
    if (action.type === "buyBait") quotedPrice = BAIT_OFFERS[action.item ?? "pack"].price;
    request = bffClient.post(endpoint, { json: { ...command, quotedPrice }, retry: 0 });
  }
  const { ledger, receipt, receivedAt, serverTime } = await request.json<
    FishingChange & { receivedAt?: number; serverTime: number }
  >();
  const elapsed = performance.now() - started;
  const serverWork = receivedAt === undefined ? 0 : Math.max(0, serverTime - receivedAt);
  const transit = Math.min(MAX_TRANSIT_ESTIMATE_MS, Math.max(0, elapsed - serverWork));
  const normalized = readFishingLedger(ledger);
  normalized.wardrobe.look = { ...EMPTY_TAILOR_LOOK, ...normalized.wardrobe.look };
  // The cast request may be much slower than the reel that follows it. Don't
  // show a bite based on that earlier request's latency: the API might still
  // consider an immediate click early. Reserve transit at the deadline instead.
  const arrivalOffset = Date.now() - serverTime;
  const offset = Math.round(arrivalOffset - transit);
  const schoolOffset = Math.round(arrivalOffset - transit / 2);
  normalized.clockOffset = schoolOffset;
  synchronizeWorld(serverTime, transit / 2);
  normalized.shy = Object.fromEntries(Object.entries(normalized.shy).map(([key, until]) => [key, until + schoolOffset]));
  // The reward may only be claimed after the server's end, like a replacement line.
  if (normalized.tourney) normalized.tourney = { ...normalized.tourney, end: normalized.tourney.end + arrivalOffset };
  if (normalized.cast) {
    normalized.cast = {
      ...normalized.cast,
      started: normalized.cast.started == null ? undefined : normalized.cast.started + schoolOffset,
      bite: normalized.cast.bite + arrivalOffset,
      end: normalized.cast.end + offset,
      recastAfter: normalized.cast.end + arrivalOffset,
    };
  }
  return { ledger: normalized, receipt, changed: Boolean(action && receipt) };
}

async function persist(owner: string, action?: FishingAction) {
  if (hasNoteWallet(owner)) return accountTransaction(action);
  return localFishingTransaction(owner, action);
}

/** Only free fishing progress crosses the guest storage boundary, including on legacy saves. */
function guestProgress({ basket, cast, records, discovered, donated, models, shy, replacements, tourney, recentCasts, food, baitLosses }: FishingLedger) {
  return { basket, cast, records, discovered, donated, models, shy, replacements, tourney, recentCasts, food, baitLosses };
}

function guestChange(ledger: FishingLedger, action: FishingAction): FishingChange {
  switch (action.type) {
    case "equipFood":
    case "cast":
    case "search":
    case "retract":
    case "reel":
    case "startTourney":
    case "donateFish":
    case "makeFishModel":
      return applyFishing(ledger, action);
    case "claimTourney":
      if (!ledger.tourney || action.at < ledger.tourney.end) return { ledger, receipt: { type: "stale" } };
      return { ledger: { ...ledger, tourney: null }, receipt: { type: "tourneyFinished" } };
    default:
      return { ledger, receipt: { type: "stale" } };
  }
}

/** IndexedDB serializes writes even across windows; receipts resolve only after commit. */
function localFishingTransaction(owner: string, action?: FishingAction): Promise<FishingChange & { changed: boolean }> {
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
        const ledger = { ...emptyFishingLedger(), ...guestProgress(readFishingLedger(get.result)) };
        change = action ? guestChange(ledger, action) : { ledger, receipt: null };
        changed = Boolean(action && change.ledger !== ledger);
        if (changed) store.put(guestProgress(change.ledger), owner);
      };
      tx.oncomplete = () => {
        db.close();
        resolve({ ...change, changed });
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}
