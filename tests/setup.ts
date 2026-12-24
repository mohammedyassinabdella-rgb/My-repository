import 'fake-indexeddb/auto';
import { afterEach } from 'vitest';

/**
 * jsdom ships `crypto.getRandomValues` but not always `crypto.subtle`. Node's
 * WebCrypto is available on `globalThis` in newer runtimes; if jsdom replaced
 * it with a partial object, recover the original from the Node module hooks
 * without requiring extra type packages.
 */
const maybeCrypto = globalThis.crypto as (Crypto & { subtle?: SubtleCrypto }) | undefined;
if (maybeCrypto && !maybeCrypto.subtle) {
  const nodeCrypto = (globalThis as unknown as { process?: { getBuiltinModule?: (id: string) => unknown } }).process?.getBuiltinModule?.('node:crypto') as
    | { webcrypto?: Crypto }
    | undefined;
  if (nodeCrypto?.webcrypto?.subtle) {
    Object.defineProperty(maybeCrypto, 'subtle', {
      value: nodeCrypto.webcrypto.subtle,
      configurable: true,
    });
  }
}

afterEach(() => {
  try {
    localStorage.clear();
    sessionStorage.clear();
  } catch {
    // storage unavailable in this environment
  }
});
