import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// Fills %SITE_URL% in index.html (canonical, og:url and share-image links) from
// VITE_SITE_URL, e.g. https://play.example.com. Unset, the canonical and og:url
// tags are dropped (they must be absolute) and the share image stays relative.
function siteUrl(mode) {
  const url = (loadEnv(mode, process.cwd(), 'VITE_').VITE_SITE_URL ?? '').replace(/\/+$/, '');
  return {
    name: 'site-url',
    transformIndexHtml(html) {
      const page = url ? html : html.replace(/^\s*<[^>]*(rel="canonical"|property="og:url")[^>]*>\n/gm, '');
      return page.replaceAll('%SITE_URL%', url);
    },
  };
}

// Offline practice (PWA): the service worker saves the app shell, the
// practice screen, the Latin fonts and the icons, so the app opens with no
// connection. API calls are never cached (packs live in localStorage, see
// src/practice/store.js). Admin, rooms and the leaderboard need the server,
// so they aren't saved. scripts/check-precache.mjs keeps the total under 5 MB.
const pwa = VitePWA({
  registerType: 'prompt',
  injectRegister: false,
  includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
  manifest: {
    name: 'Rebus Puzzle Game',
    short_name: 'Rebus',
    description: 'Guess the picture. Beat your friends. Practise offline.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#3524a8',
    theme_color: '#3524a8',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  },
  workbox: {
    globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}', 'assets/*-latin-*.woff2', 'assets/*-latin-ext-*.woff2'],
    globIgnores: ['og-image.png', '**/PuzzleEditScreen-*.js', '**/PuzzlesScreen-*.js', '**/RoomScreen-*.js', '**/LeaderboardScreen-*.js', '**/adminPuzzles-*.js', '**/Admin*Screen-*.js', '**/admin-*.js', '**/AdminNav-*.js', '**/ConfirmSheet-*.js', '**/PuzzlePreview-*.js', '**/adminFormat-*.js', '**/Competition*Screen-*.js', '**/competitions-*.js', '**/competitionFormat-*.js', '**/Sponsored*Screen-*.js', '**/sponsored-*.js', '**/sponsoredFormat-*.js', '**/SponsoredBy-*.js', '**/PrizeFields-*.js'],
    navigateFallback: '/index.html',
    navigateFallbackDenylist: [/^\/api\//],
    cleanupOutdatedCaches: true,
    runtimeCaching: [],
  },
});

export default defineConfig(({ mode }) => ({
  plugins: [react(), siteUrl(mode), pwa],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.js',
    alias: { 'virtual:pwa-register/react': new URL('./src/pwa/registerStub.js', import.meta.url).pathname },
  },
}));
