import { handleProxyRequest } from '../server/search-proxy.mjs';

export default async function handler(req, res) {
  await handleProxyRequest(req, res);
}
