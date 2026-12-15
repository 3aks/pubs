/**
 * Native storage placeholder. The store apps (week 12+) swap this for expo-sqlite with the
 * same backup format; until then native builds keep ticks in memory only.
 */
const memory = new Map<string, unknown>();

export async function load<T>(key: string): Promise<T | undefined> {
  return memory.get(key) as T | undefined;
}

export async function save<T>(key: string, value: T): Promise<void> {
  memory.set(key, value);
}

export async function requestPersistence() {}
