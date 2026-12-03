import { updateDeviceReading, type ReadingAttempt, type ReadingCommand, type ReadingStore } from "@kordi/practice/pop-reading";

function transact(command?: ReadingCommand): Promise<ReadingAttempt[]> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("kordi-pop-reading-v1", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("course");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction("course", command ? "readwrite" : "readonly");
      const store = tx.objectStore("course");
      const read = store.get("pop");
      let records: ReadingAttempt[];
      read.onsuccess = () => {
        records = read.result ?? [];
        if (command) {
          try {
            records = updateDeviceReading(records, command, new Date());
            store.put(records, "pop");
          } catch (error) {
            tx.abort();
            reject(error);
          }
        }
      };
      tx.oncomplete = () => { db.close(); resolve(records); };
      tx.onabort = () => { db.close(); reject(tx.error ?? Error("Aborted")); };
    };
  });
}

export const deviceReadingStore: ReadingStore = { read: () => transact(), write: (cmd) => transact(cmd) };
