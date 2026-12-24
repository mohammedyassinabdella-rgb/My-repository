import type { LibraryState } from '../types';

const MAX_QUEUE_ENTRIES = 10;

/**
 * Optional sync endpoint (build-time env). When present, authenticated local
 * accounts queue their snapshots here and flush them when online.
 *
 * NOTE: this is a forward-compatible hook only. There is no backend in this
 * repository, and the local account cannot authenticate against a real server
 * yet — pair VITE_SYNC_ENDPOINT with your own authenticated API before relying
 * on it for multi-device sync.
 */
const syncEndpoint = (import.meta.env.VITE_SYNC_ENDPOINT as string | undefined)?.trim() || undefined;

interface QueueEntry {
  id: string;
  createdAt: number;
  state: LibraryState;
}

/** Queue storage is scoped per owner: "hekaya:user:<id>:sync-queue:v1". */
export function syncQueueKey(ownerKey: string): string {
  return `hekaya:${ownerKey}:sync-queue:v1`;
}

export function isSyncConfigured(): boolean {
  return Boolean(syncEndpoint);
}

function isAccountOwner(ownerKey: string): boolean {
  return ownerKey.startsWith('user:');
}

function readQueue(ownerKey: string): QueueEntry[] {
  if (!isAccountOwner(ownerKey)) return [];
  try {
    const value = JSON.parse(localStorage.getItem(syncQueueKey(ownerKey)) || '[]') as unknown;
    if (!Array.isArray(value)) return [];
    return value.filter(
      (entry): entry is QueueEntry =>
        Boolean(entry) &&
        typeof (entry as QueueEntry).id === 'string' &&
        typeof (entry as QueueEntry).createdAt === 'number' &&
        Boolean((entry as QueueEntry).state),
    );
  } catch {
    return [];
  }
}

/**
 * Queue a snapshot for sync. Guest drafts are deliberately excluded: only
 * authenticated accounts ever leave the device, and only to the configured
 * `VITE_SYNC_ENDPOINT`.
 */
export function queueLibrarySnapshot(ownerKey: string, state: LibraryState): void {
  if (!isAccountOwner(ownerKey) || !syncEndpoint) return;
  try {
    const queue = readQueue(ownerKey);
    queue.push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
      createdAt: Date.now(),
      state,
    });
    localStorage.setItem(syncQueueKey(ownerKey), JSON.stringify(queue.slice(-MAX_QUEUE_ENTRIES)));
  } catch {
    // Local library remains the source of truth when storage is blocked.
  }
}

export async function flushLibrarySyncQueue(ownerKey: string): Promise<boolean> {
  if (!isAccountOwner(ownerKey)) return false;
  if (!syncEndpoint || (typeof navigator !== 'undefined' && navigator.onLine === false)) return false;
  const queue = readQueue(ownerKey);
  if (!queue.length) return true;
  try {
    const response = await fetch(syncEndpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ version: 1, owner: ownerKey, entries: queue }),
    });
    if (!response.ok) return false;
    // Only clear the entries we actually sent, preserving anything queued mid-flight.
    const sentIds = new Set(queue.map((entry) => entry.id));
    const remaining = readQueue(ownerKey).filter((entry) => !sentIds.has(entry.id));
    if (remaining.length) localStorage.setItem(syncQueueKey(ownerKey), JSON.stringify(remaining));
    else localStorage.removeItem(syncQueueKey(ownerKey));
    return true;
  } catch {
    return false;
  }
}

export function pendingSyncCount(ownerKey: string): number {
  return readQueue(ownerKey).length;
}
