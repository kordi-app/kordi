import type { FishingAction, FishingChange, FishingLedger } from "./neon-fishing";

type PendingRead = { promise: Promise<FishingChange>; next?: Promise<FishingChange> };
const snapshot = ({ ledger }: FishingChange): FishingChange => ({ ledger, receipt: null });

type Listener = (ledger: FishingLedger | null) => void;
type Persist = (owner: string, action?: FishingAction) => Promise<FishingChange & { changed?: boolean }>;
const CHANNEL = "kordi-harbor-update";

/** One in-tab stream per owner. Only an open view or an unfinished request keeps it alive. */
export function createHarborFeed(persist: Persist) {
  const feeds = new Map<string, ReturnType<typeof open>>();

  function open(owner: string) {
    const listeners = new Set<Listener>();
    let saved: FishingLedger | null | undefined;
    let read: PendingRead | undefined;
    let write: Promise<FishingChange> | undefined;
    let channel: BroadcastChannel | undefined;
    let peerChanged = false;

    function connect() {
      if (channel || typeof BroadcastChannel === "undefined") return;
      channel = new BroadcastChannel(CHANNEL);
      channel.onmessage = ({ data }) => {
        if (data === owner) invalidate();
      };
    }

    function release() {
      if (listeners.size || read || write) return;
      channel?.close();
      channel = undefined;
      feeds.delete(owner);
    }

    function publish(ledger: FishingLedger | null) {
      if (!listeners.size) return;
      saved = ledger;
      listeners.forEach((listener) => listener(ledger));
    }

    function load(): Promise<FishingChange> {
      if (write) return write.then((change) => (saved === null ? load() : snapshot(change)));
      if (read) return read.promise;
      connect();
      const operation: PendingRead = {
        promise: persist(owner)
          .then(
            (change) => {
              if (operation.next) return operation.next.then(snapshot);
              publish(change.ledger);
              return snapshot(change);
            },
            (error: unknown) => {
              if (operation.next) return operation.next.then(snapshot);
              publish(null);
              throw error;
            },
          )
          .finally(() => {
            if (read === operation) {
              read = undefined;
              release();
            }
          }),
      };
      read = operation;
      return operation.promise;
    }

    function refresh() {
      // Subscribers receive read failures through publish(null).
      void load().catch(() => {});
    }

    function invalidate() {
      if (write) {
        // A peer can commit before or after this tab's in-flight POST.
        peerChanged = true;
      } else {
        const previous = read;
        read = undefined;
        const fresh = load();
        if (previous) previous.next = fresh;
        void fresh.catch(() => {});
      }
    }

    function mutate(action: FishingAction) {
      connect();
      // Never wait for a slow GET to submit a timed reel. Only writes are ordered.
      const previous = read;
      read = undefined;
      async function reconcile() {
        // Another tab can commit while our verification GET is in flight.
        let ledger: FishingLedger;
        do {
          peerChanged = false;
          ({ ledger } = await persist(owner));
        } while (peerChanged);
        return ledger;
      }

      const commit = async () => {
        let change: Awaited<ReturnType<Persist>>;
        try {
          change = await persist(owner, action);
        } catch (error) {
          // A missing response can still mean the server committed the command.
          if (listeners.size) {
            try {
              publish(await reconcile());
            } catch {
              publish(null);
            }
          }
          throw error;
        }
        // BroadcastChannel omits the sending channel. Our own views take this receipt directly.
        if (change.changed) channel?.postMessage(owner);
        let ledger = change.ledger;
        if (peerChanged) {
          try {
            ledger = await reconcile();
          } catch {
            // Keep the command's genuine receipt. Views see the failed verification and can retry.
            publish(null);
            return { ledger, receipt: change.receipt };
          }
        }
        publish(ledger);
        return { ledger, receipt: change.receipt };
      };
      const request: Promise<FishingChange> = (write ? write.then(commit, commit) : commit()).finally(() => {
        if (write === request) {
          write = undefined;
          release();
        }
      });
      write = request;
      if (previous) previous.next = request;
      return request;
    }

    function subscribe(listener: Listener) {
      listeners.add(listener);
      if (listeners.size === 1) {
        connect();
        window.addEventListener("focus", refresh);
      }
      if (saved !== undefined) listener(saved);
      if (!saved) refresh();
      return () => {
        listeners.delete(listener);
        if (listeners.size) return;
        window.removeEventListener("focus", refresh);
        saved = undefined;
        release();
      };
    }

    // Other endpoints (such as village respawn) also commit wallet changes.
    function refreshAfterCommit() {
      connect();
      channel?.postMessage(owner);
      invalidate();
    }

    return { load, mutate, subscribe, refreshAfterCommit };
  }

  return (owner: string) => {
    let feed = feeds.get(owner);
    if (!feed) {
      feed = open(owner);
      feeds.set(owner, feed);
    }
    return feed;
  };
}
