import { createStore, get, set } from 'idb-keyval';

/** Local-first storage in the browser's IndexedDB. Nothing leaves the device. */
const store = typeof indexedDB === 'undefined' ? null : createStore('cardiff-pubs', 'kv');

export async function load<T>(key: string): Promise<T | undefined> {
  return store ? get<T>(key, store) : undefined;
}

export async function save<T>(key: string, value: T): Promise<void> {
  if (store) await set(key, value, store);
}

/** Ask the browser not to evict our data (Chrome/Android usually agree for installed apps). */
export async function requestPersistence() {
  try {
    if (navigator.storage?.persisted && !(await navigator.storage.persisted())) {
      await navigator.storage.persist?.();
    }
  } catch {
    // Not supported: the backup file is the fallback.
  }
}
