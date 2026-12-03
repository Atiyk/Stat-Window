import { defineConfig } from 'vite';

/** Bundles the challenge-link and preview-image function into api/share.js (npm run api:build). */
export default defineConfig({
  publicDir: false,
  build: {
    ssr: 'server/vercel-share-entry.ts',
    outDir: 'api',
    emptyOutDir: false,
    target: 'node20',
    minify: false,
    sourcemap: false,
    rollupOptions: { external: ['@napi-rs/canvas'], output: { entryFileNames: 'share.js', format: 'es' } },
  },
  ssr: { noExternal: true, external: ['@napi-rs/canvas'] },
});
