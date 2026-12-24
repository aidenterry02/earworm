/** Uploaded audio lives in IndexedDB because localStorage is too small for it. */
const DB = 'earworm-audio';
const STORE = 'blobs';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = action(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export const saveBlob = (id: string, blob: Blob) => run('readwrite', (s) => s.put(blob, id));
export const loadBlob = (id: string) => run<Blob | undefined>('readonly', (s) => s.get(id));
export const deleteBlob = (id: string) => run('readwrite', (s) => s.delete(id));
