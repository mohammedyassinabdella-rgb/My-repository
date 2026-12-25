/**
 * Fetches JSON from a search provider through the same-origin `/api/search`
 * proxy (which keeps server-side keys such as TMDB_API_KEY private), and falls
 * back to a direct HTTPS request for public CORS-enabled providers when the
 * proxy is missing or down (static hosting, preview builds, transient 5xx).
 */

export type ProviderErrorCode = 'timeout' | 'rate_limit' | 'network' | 'invalid_response';

export class ProviderError extends Error {
  code: ProviderErrorCode;
  status?: number;
  constructor(code: ProviderErrorCode, message: string, status?: number) {
    super(message);
    this.name = 'ProviderError';
    this.code = code;
    this.status = status;
  }
}

/**
 * Hosts that are safe to call directly from the browser (public, keyless,
 * CORS enabled). TMDB is deliberately excluded — it needs the server proxy so
 * the API key never reaches the client.
 */
export const DIRECT_FETCH_HOSTS = new Set([
  'openlibrary.org',
  'covers.openlibrary.org',
  'www.googleapis.com',
  'books.google.com',
  'en.wikipedia.org',
  'ar.wikipedia.org',
  'api.tvmaze.com',
  'archive.org',
  'www.wikidata.org',
  'commons.wikimedia.org',
]);

export function isDirectFetchAllowed(rawUrl: string): boolean {
  try {
    const url = new URL(rawUrl);
    return url.protocol === 'https:' && DIRECT_FETCH_HOSTS.has(url.hostname);
  } catch {
    return false;
  }
}

async function fetchWithTimeout(url: string, timeoutMs: number, fetchImpl: typeof fetch): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
  } finally {
    clearTimeout(timer);
  }
}

interface Attempt<T> {
  data?: T;
  error?: ProviderError;
}

async function attemptJson<T>(url: string, timeoutMs: number, fetchImpl: typeof fetch): Promise<Attempt<T>> {
  let response: Response;
  try {
    response = await fetchWithTimeout(url, timeoutMs, fetchImpl);
  } catch (error) {
    if ((error as Error)?.name === 'AbortError') {
      return { error: new ProviderError('timeout', 'انتهت مهلة الاتصال بالمصدر.') };
    }
    return { error: new ProviderError('network', 'تعذّر الاتصال بالمصدر.') };
  }

  let text = '';
  try {
    text = await response.text();
  } catch {
    return { error: new ProviderError('network', 'تعذّر قراءة رد المصدر.') };
  }

  if (!response.ok) {
    let detail = '';
    try {
      const parsed = JSON.parse(text) as { error?: unknown };
      if (typeof parsed?.error === 'string') detail = parsed.error;
    } catch {
      // HTML/plain error page — ignore the body.
    }
    if (response.status === 429) {
      return { error: new ProviderError('rate_limit', detail || 'المصدر مشغول شوية.', 429) };
    }
    return { error: new ProviderError('network', detail || `المصدر رد برمز ${response.status}.`, response.status) };
  }

  try {
    return { data: JSON.parse(text) as T };
  } catch {
    return { error: new ProviderError('invalid_response', 'المصدر بعت رد غير متوقع.', response.status) };
  }
}

export interface ProviderFetchOptions {
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  proxyPath?: string;
  /** Set false to force proxy-only behaviour (used for key-protected providers). */
  directFallback?: boolean;
}

export async function fetchProviderJson<T>(url: string, options: ProviderFetchOptions = {}): Promise<T> {
  if (!/^https:\/\//i.test(url)) {
    throw new ProviderError('network', 'مصدر البحث غير مسموح.');
  }
  const timeoutMs = options.timeoutMs ?? 10000;
  const fetchImpl = options.fetchImpl ?? fetch;
  const proxyPath = options.proxyPath ?? '/api/search';
  const proxyUrl = `${proxyPath}?url=${encodeURIComponent(url)}`;

  const viaProxy = await attemptJson<T>(proxyUrl, timeoutMs, fetchImpl);
  if (viaProxy.data !== undefined) return viaProxy.data;

  const proxyError = viaProxy.error ?? new ProviderError('network', 'تعذّر الاتصال بالخادم.');
  // Rate limiting and rejected requests should surface immediately. For missing
  // proxy routes (404/405), upstream 5xx/502 or an HTML SPA fallback (parsed as
  // invalid JSON) we retry public providers directly.
  if (proxyError.code === 'rate_limit') throw proxyError;
  if (proxyError.status === 400) throw proxyError;

  const allowDirect = options.directFallback !== false && isDirectFetchAllowed(url);
  if (!allowDirect) throw proxyError;

  const direct = await attemptJson<T>(url, Math.min(timeoutMs, 8000), fetchImpl);
  if (direct.data !== undefined) return direct.data;
  throw direct.error ?? proxyError;
}
