declare module './server/search-proxy.mjs' {
  export function handleProxyRequest(req: unknown, res: unknown): Promise<boolean>;
}
