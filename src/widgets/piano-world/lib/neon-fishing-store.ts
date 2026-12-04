import {
  applyFishing,
  emptyFishingLedger,
  type FishingAction,
  type FishingChange,
  type FishingLedger,
} from "./neon-fishing";

const DATABASE = "kordi-neon-fishing-v1";
const STORE = "ledgers";

/** IndexedDB serializes writes even across windows; receipts resolve only after commit. */
export function fishingTransaction(owner: string, action?: FishingAction): Promise<FishingChange> {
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
      get.onsuccess = () => {
        const ledger: FishingLedger = get.result ?? emptyFishingLedger();
        change = action ? applyFishing(ledger, action) : { ledger, receipt: null };
        if (action && change.ledger !== ledger) store.put(change.ledger, owner);
      };
      tx.oncomplete = () => {
        db.close();
        resolve(change);
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}
