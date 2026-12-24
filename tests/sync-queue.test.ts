import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LibraryState } from '../src/types';
import { createFreshState } from '../src/lib/storage';

function state(): LibraryState {
  return createFreshState('محمد');
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('sync queue scoping', () => {
  it('never queues guest drafts — only authenticated user owners — and flushes to the configured endpoint', async () => {
    vi.stubEnv('VITE_SYNC_ENDPOINT', 'https://sync.example.test/api/library');
    vi.resetModules();
    const queue = await import('../src/lib/sync-queue');

    expect(queue.isSyncConfigured()).toBe(true);
    expect(queue.syncQueueKey('user:u-1')).toBe('hekaya:user:u-1:sync-queue:v1');

    // Guest drafts are local-only and never written to the sync queue.
    queue.queueLibrarySnapshot('guest', state());
    expect(queue.pendingSyncCount('guest')).toBe(0);
    expect(localStorage.getItem(queue.syncQueueKey('guest'))).toBeNull();
    expect(localStorage.getItem('hekaya:guest:sync-queue:v1')).toBeNull();

    // User queues are scoped per account and capped.
    for (let i = 0; i < 12; i += 1) queue.queueLibrarySnapshot('user:u-1', state());
    expect(queue.pendingSyncCount('user:u-1')).toBe(10);
    expect(queue.pendingSyncCount('user:u-2')).toBe(0);
    const stored = JSON.parse(localStorage.getItem(queue.syncQueueKey('user:u-1'))!) as unknown[];
    expect(stored).toHaveLength(10);

    // Non-account owners cannot be flushed.
    await expect(queue.flushLibrarySyncQueue('guest')).resolves.toBe(false);

    const fetchMock = vi.fn(async () => ({ ok: true } as Response));
    vi.stubGlobal('fetch', fetchMock);
    await expect(queue.flushLibrarySyncQueue('user:u-1')).resolves.toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const call = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(call[0]).toBe('https://sync.example.test/api/library');
    expect(call[1].method).toBe('POST');
    const body = JSON.parse(String(call[1].body)) as { version: number; owner: string; entries: unknown[] };
    expect(body.version).toBe(1);
    expect(body.owner).toBe('user:u-1');
    expect(body.entries).toHaveLength(10);
    expect(queue.pendingSyncCount('user:u-1')).toBe(0);
    expect(localStorage.getItem(queue.syncQueueKey('user:u-1'))).toBeNull();

    // A server error keeps the queue so it can be retried later.
    queue.queueLibrarySnapshot('user:u-1', state());
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 503 } as Response)));
    await expect(queue.flushLibrarySyncQueue('user:u-1')).resolves.toBe(false);
    expect(queue.pendingSyncCount('user:u-1')).toBe(1);
  });

  it('is a no-op when no sync endpoint is configured (default build)', async () => {
    vi.stubEnv('VITE_SYNC_ENDPOINT', '');
    vi.resetModules();
    const queue = await import('../src/lib/sync-queue');

    expect(queue.isSyncConfigured()).toBe(false);
    queue.queueLibrarySnapshot('user:u-1', state());
    expect(queue.pendingSyncCount('user:u-1')).toBe(0);
    await expect(queue.flushLibrarySyncQueue('user:u-1')).resolves.toBe(false);
  });
});
