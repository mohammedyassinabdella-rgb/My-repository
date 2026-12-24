import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { handleProxyRequest } from './server/search-proxy.mjs';

type Middlewares = {
  use: (handler: (req: never, res: never, next: () => void) => void) => void;
};

/**
 * Same-origin search proxy for both `vite dev` and `vite preview`, so the
 * production build served locally never tries to reach provider APIs (or TMDB
 * with its server-side key) directly. Mirrors `server/search-proxy.mjs` / the
 * serverless `api/search.js` handler.
 */
function attachSearchProxy(middlewares: Middlewares) {
  middlewares.use((req, res, next) => {
    void handleProxyRequest(req, res).then((handled) => { if (!handled) next(); }).catch(next);
  });
}

const searchProxy = {
  name: 'hekaya-search-proxy',
  configureServer(server: { middlewares: Middlewares }) {
    attachSearchProxy(server.middlewares);
  },
  configurePreviewServer(server: { middlewares: Middlewares }) {
    attachSearchProxy(server.middlewares);
  },
};

export default defineConfig({
  plugins: [react(), searchProxy],
  server: {
    port: 5173,
    strictPort: true,
  },
  preview: {
    port: 4173,
    strictPort: true,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('lucide-react')) return 'icons';
          if (id.includes('framer-motion') || id.includes('motion-dom') || id.includes('motion-utils')) return 'motion';
          if (id.includes('react') || id.includes('scheduler')) return 'react';
          return 'vendor';
        },
      },
    },
  },
});
