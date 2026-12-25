const ALLOWED_HOSTS = new Set([
  'openlibrary.org', 'covers.openlibrary.org', 'www.googleapis.com', 'books.google.com',
  'en.wikipedia.org', 'ar.wikipedia.org', 'api.tvmaze.com', 'api.themoviedb.org',
  'archive.org', 'www.wikidata.org',
  'commons.wikimedia.org',
]);

export async function fetchAllowedTarget(raw, env = process.env) {
  let url;
  try { url = new URL(raw); } catch { throw new Error('رابط المصدر غير صالح.'); }
  if (!ALLOWED_HOSTS.has(url.hostname)) throw new Error('مصدر البحث غير مسموح.');
  if (url.hostname === 'api.themoviedb.org') {
    const key = env.TMDB_API_KEY;
    if (!key) throw new Error('مفتاح TMDB غير مضبوط في الخادم.');
    url.searchParams.set('api_key', key);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const response = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
    const body = await response.text();
    if (!response.ok) throw new Error(`مصدر البحث رد برمز ${response.status}.`);
    return body;
  } finally { clearTimeout(timer); }
}

export async function handleProxyRequest(req, res, env = process.env) {
  const url = new URL(req.url || '/', 'http://localhost');
  if (url.pathname !== '/api/search') return false;
  if (req.method !== 'GET') {
    res.statusCode = 405; res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Method not allowed' })); return true;
  }
  const target = url.searchParams.get('url');
  if (!target) {
    res.statusCode = 400; res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Missing URL' })); return true;
  }
  try {
    const body = await fetchAllowedTarget(target, env);
    res.statusCode = 200; res.setHeader('content-type', 'application/json; charset=utf-8');
    res.setHeader('cache-control', 'public, max-age=60, stale-while-revalidate=300');
    res.end(body);
  } catch (error) {
    res.statusCode = 502; res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: error instanceof Error ? error.message : 'Search provider failed' }));
  }
  return true;
}
