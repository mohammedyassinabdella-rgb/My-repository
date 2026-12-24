import type { SearchOutcome } from '../types';

const DB_NAME = 'hekaya-search';
const STORE = 'queries';
const DB_VERSION = 1;
const MEMORY = new Map<string, SearchOutcome>();

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
    request.onblocked = () => resolve(null);
  });
}

export async function readSearchCache(key: string): Promise<SearchOutcome | null> {
  const db = await openDb();
  if (!db) return MEMORY.get(key) ?? null;
  return new Promise((resolve) => {
    const request = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
    request.onsuccess = () => resolve((request.result as SearchOutcome | undefined) ?? MEMORY.get(key) ?? null);
    request.onerror = () => resolve(MEMORY.get(key) ?? null);
  });
}

export async function writeSearchCache(key: string, value: SearchOutcome): Promise<void> {
  MEMORY.set(key, value);
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
    tx.onabort = () => resolve();
  });
}

export function clearMemorySearchCache(): void { MEMORY.clear(); }
