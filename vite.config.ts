import { defineConfig } from 'vite';

// 단백질·저당 특가 (protein-deal) — 앱인토스 WebView 미니앱
// 빌드 결과(dist/)를 `ait build`가 그대로 감싸 protein-deal.ait를 만든다.
export default defineConfig({
  base: './',
  publicDir: 'public',
  server: {
    host: '0.0.0.0',
    port: 5173,
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    assetsInlineLimit: 0,
  },
});
