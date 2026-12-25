import { describe, it, expect, vi } from 'vitest';
import {
  DIRECT_FETCH_HOSTS,
  ProviderError,
  fetchProviderJson,
  isDirectFetchAllowed,
} from '../src/lib/provider-fetch';

function fakeResponse(body: string, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => body,
  } as Response;
}

const OPENLIBRARY = 'https://openlibrary.org/search.json?q=dune';
const TMDB = 'https://api.themoviedb.org/3/search/multi?query=dune';
const PROXY_OPENLIBRARY = `/api/search?url=${encodeURIComponent(OPENLIBRARY)}`;

describe('provider fetch safety rules', () => {
  it('only allows public, keyless, CORS-enabled https hosts for direct fallback', () => {
    expect(isDirectFetchAllowed('https://openlibrary.org/search.json?q=dune')).toBe(true);
    expect(isDirectFetchAllowed('https://api.tvmaze.com/search/shows?q=dune')).toBe(true);
    expect(isDirectFetchAllowed('https://ar.wikipedia.org/w/api.php')).toBe(true);
    expect(isDirectFetchAllowed('https://www.wikidata.org/w/api.php')).toBe(true);
    expect(isDirectFetchAllowed('https://commons.wikimedia.org/w/api.php')).toBe(true);
    expect(isDirectFetchAllowed('https://archive.org/advancedsearch.php')).toBe(true);
    expect(isDirectFetchAllowed(TMDB)).toBe(false);
    expect(isDirectFetchAllowed('https://api.themoviedb.org/3/search/multi')).toBe(false);
    expect(isDirectFetchAllowed('http://openlibrary.org/search.json')).toBe(false);
    expect(isDirectFetchAllowed('https://evil.example.com/search')).toBe(false);
    expect(isDirectFetchAllowed('not a url')).toBe(false);
    expect(DIRECT_FETCH_HOSTS.has('api.themoviedb.org')).toBe(false);
  });

  it('rejects non-https provider URLs before any network call', async () => {
    const fetchImpl = vi.fn();
    await expect(
      fetchProviderJson('http://openlibrary.org/search.json', { fetchImpl: fetchImpl as unknown as typeof fetch }),
    ).rejects.toBeInstanceOf(ProviderError);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe('fetchProviderJson — proxy first, guarded direct fallback', () => {
  it('uses the same-origin /api/search proxy when it answers', async () => {
    const fetchImpl = vi.fn(async (_input: RequestInfo | URL) => fakeResponse(JSON.stringify({ docs: [{ key: 'dune' }] })));
    const data = await fetchProviderJson<{ docs: Array<{ key: string }> }>(OPENLIBRARY, {
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    expect(data.docs[0].key).toBe('dune');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0][0]).toBe(PROXY_OPENLIBRARY);
    expect(fetchImpl).not.toHaveBeenCalledWith(OPENLIBRARY, expect.anything());
  });

  it('supports a custom proxy path', async () => {
    const fetchImpl = vi.fn(async (_input: RequestInfo | URL) => fakeResponse('{"ok":true}'));
    await fetchProviderJson(OPENLIBRARY, {
      fetchImpl: fetchImpl as unknown as typeof fetch,
      proxyPath: '/custom-proxy',
    });
    expect(fetchImpl.mock.calls[0][0]).toBe(`/custom-proxy?url=${encodeURIComponent(OPENLIBRARY)}`);
  });

  it('falls back to the public provider directly when the proxy 404s or returns the SPA HTML', async () => {
    const notFound = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).startsWith('/api/search')) return fakeResponse('Not found', 404);
      return fakeResponse(JSON.stringify({ direct: true }));
    });
    await expect(
      fetchProviderJson(OPENLIBRARY, { fetchImpl: notFound as unknown as typeof fetch }),
    ).resolves.toEqual({ direct: true });
    expect(notFound).toHaveBeenCalledTimes(2);
    expect(notFound.mock.calls[1][0]).toBe(OPENLIBRARY);

    const spaHtml = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).startsWith('/api/search')) return fakeResponse('<!doctype html><html></html>', 200);
      return fakeResponse(JSON.stringify({ docs: [] }));
    });
    await expect(
      fetchProviderJson(OPENLIBRARY, { fetchImpl: spaHtml as unknown as typeof fetch }),
    ).resolves.toEqual({ docs: [] });
    expect(spaHtml).toHaveBeenCalledTimes(2);
    expect(spaHtml.mock.calls[1][0]).toBe(OPENLIBRARY);
  });

  it('never calls TMDB directly from the browser — the API key stays server-side', async () => {
    const fetchImpl = vi.fn(async (_input: RequestInfo | URL) =>
      fakeResponse(JSON.stringify({ error: 'مفتاح TMDB غير مضبوط في الخادم.' }), 502),
    );
    await expect(
      fetchProviderJson(TMDB, { fetchImpl: fetchImpl as unknown as typeof fetch }),
    ).rejects.toMatchObject({ name: 'ProviderError', code: 'network', status: 502 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0][0]).toBe(`/api/search?url=${encodeURIComponent(TMDB)}`);
    expect(String(fetchImpl.mock.calls[0][0])).not.toContain('api_key');
  });

  it('respects directFallback: false even for public providers', async () => {
    const fetchImpl = vi.fn(async (_input: RequestInfo | URL) => fakeResponse('{"error":"down"}', 502));
    await expect(
      fetchProviderJson(OPENLIBRARY, {
        fetchImpl: fetchImpl as unknown as typeof fetch,
        directFallback: false,
      }),
    ).rejects.toMatchObject({ code: 'network', status: 502, message: 'down' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('does not bypass rate limits or rejected requests with a direct retry', async () => {
    const limited = vi.fn(async () => fakeResponse('{"error":"slow down"}', 429));
    await expect(
      fetchProviderJson(OPENLIBRARY, { fetchImpl: limited as unknown as typeof fetch }),
    ).rejects.toMatchObject({ code: 'rate_limit', status: 429, message: 'slow down' });
    expect(limited).toHaveBeenCalledTimes(1);

    const rejected = vi.fn(async () => fakeResponse('{"error":"bad url"}', 400));
    await expect(
      fetchProviderJson(OPENLIBRARY, { fetchImpl: rejected as unknown as typeof fetch }),
    ).rejects.toMatchObject({ code: 'network', status: 400, message: 'bad url' });
    expect(rejected).toHaveBeenCalledTimes(1);
  });

  it('does not fall back to disallowed hosts', async () => {
    const fetchImpl = vi.fn(async () => fakeResponse('{"error":"blocked"}', 502));
    await expect(
      fetchProviderJson('https://evil.example.com/data.json', {
        fetchImpl: fetchImpl as unknown as typeof fetch,
      }),
    ).rejects.toBeInstanceOf(ProviderError);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('surfaces invalid JSON from the direct provider too', async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).startsWith('/api/search')) return fakeResponse('<html>SPA</html>', 200);
      return fakeResponse('<html>upstream error</html>', 200);
    });
    await expect(
      fetchProviderJson(OPENLIBRARY, { fetchImpl: fetchImpl as unknown as typeof fetch }),
    ).rejects.toMatchObject({ code: 'invalid_response' });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('maps aborted/hanging requests to a timeout ProviderError', async () => {
    const hanging = vi.fn(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
          });
        }),
    );

    await expect(
      fetchProviderJson(TMDB, {
        fetchImpl: hanging as unknown as typeof fetch,
        timeoutMs: 15,
      }),
    ).rejects.toMatchObject({ code: 'timeout' });
    expect(hanging).toHaveBeenCalledTimes(1);
  });
});
