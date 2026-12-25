import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchAllowedTarget } from '../server/search-proxy.mjs';

afterEach(() => vi.unstubAllGlobals());

describe('search proxy provider allowlist', () => {
  it('accepts the new public catalog sources', async () => {
    const fetchMock = vi.fn(async () => new Response('{"ok":true}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchAllowedTarget('https://www.wikidata.org/w/api.php?action=wbsearchentities')).resolves.toBe('{"ok":true}');
    await expect(fetchAllowedTarget('https://commons.wikimedia.org/w/api.php?action=query')).resolves.toBe('{"ok":true}');
    await expect(fetchAllowedTarget('https://archive.org/advancedsearch.php?q=book')).resolves.toBe('{"ok":true}');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('rejects unknown hosts before making a network request', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchAllowedTarget('https://example.invalid/search')).rejects.toThrow('مصدر البحث غير مسموح.');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
