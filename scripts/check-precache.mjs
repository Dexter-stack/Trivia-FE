// Fails the build if the files the service worker saves for offline use
// pass 5 MB (step 11's cap). Reads the precache list from dist/sw.js.
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const LIMIT = 5 * 1024 * 1024;
const dist = new URL('../dist/', import.meta.url).pathname;
const sw = readFileSync(join(dist, 'sw.js'), 'utf8');
const urls = [...new Set([...sw.matchAll(/url:"([^"]+)"/g)].map((m) => m[1]))];
if (urls.length === 0) {
  console.error('check-precache: no precache list found in dist/sw.js');
  process.exit(1);
}
const total = urls.reduce((sum, url) => sum + statSync(join(dist, url)).size, 0);
const mb = (n) => (n / 1024 / 1024).toFixed(2);
console.log(`Offline precache: ${urls.length} files, ${mb(total)} MB of ${mb(LIMIT)} MB.`);
if (total > LIMIT) {
  console.error('check-precache: over the 5 MB offline cap. Leave more files out (workbox.globIgnores in vite.config.js).');
  process.exit(1);
}
