import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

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

export default defineConfig(({ mode }) => ({
  plugins: [react(), siteUrl(mode)],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.js',
  },
}));
