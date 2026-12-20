// Smoke test: start the built server with no database and check every route.
//
//   npm run build && node scripts/smoke.mjs          exit 1 on any failure
//   node scripts/smoke.mjs http://host:port          test a running server instead
//
// Pages must render with the database down (the nav pill goes red), so no DB is needed here.
import { spawn } from 'node:child_process';

const PORT = 4399;
let base = process.argv[2];
let server;
if (!base) {
  base = `http://127.0.0.1:${PORT}`;
  // Nothing listens on 127.0.0.9, so every query is refused at once.
  server = spawn(process.execPath, ['dist/server/entry.mjs'], {
    env: { ...process.env, HOST: '127.0.0.1', PORT: String(PORT), DB_HOST: '127.0.0.9', TURNSTILE_SECRET: '' },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  for (let i = 0; ; i++) {
    try { await fetch(`${base}/health`); break; } catch { if (i > 50) throw new Error('server did not start'); }
    await new Promise((r) => setTimeout(r, 100));
  }
}

const failures = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failures.push(what); };
const get = (path, init = {}) => fetch(base + path, { redirect: 'manual', ...init });

// Status plus a marker unique to each page's own content.
const PAGES = {
  '/': 'id="homelabCanvas" data-mode="hero"',
  '/infrastructure': '<div class="section-title">Guests</div>',
  '/kubernetes': '<h1>KUBERNETES</h1>',
  '/topology': 'id="homelabCanvas" data-mode="explore"',
  '/guestbook': 'Post a Message',
};
// The site's own content rule (src/data/infrastructure.ts): no addresses on the public pages.
const IPV4 = /\b(?:\d{1,3}\.){3}\d{1,3}\b/;
let asset;
for (const [path, marker] of Object.entries(PAGES)) {
  const res = await get(path);
  const html = await res.text();
  check(res.status === 200, `${path} 200 (got ${res.status})`);
  check(html.includes(marker), `${path} has ${marker}`);
  check(!IPV4.test(html), `${path} has no IPv4 address${IPV4.test(html) ? ` (found ${html.match(IPV4)[0]})` : ''}`);
  check(res.headers.get('cache-control') === 'no-store', `${path} Cache-Control no-store`);
  check((res.headers.get('content-security-policy') ?? '').includes("script-src 'self' https://challenges.cloudflare.com"), `${path} CSP`);
  check(!/<script(?![^>]*\bsrc=)(?![^>]*type="application\/json")[^>]*>/.test(html), `${path} has no inline script`);
  asset ??= html.match(/\/_astro\/[^"']+\.js/)?.[0];
}

const health = await get('/health');
check(health.status === 200 && (await health.text()).trim() === 'healthy', '/health 200 healthy');

for (const [from, to] of [['/index.php', '/'], ['/homelab.php', '/infrastructure'], ['/guestbook.php?page=2', '/guestbook?page=2']]) {
  const res = await get(from);
  check(res.status === 301 && res.headers.get('location') === to, `${from} 301 -> ${to} (got ${res.status} ${res.headers.get('location')})`);
}

check((await get('/no-such-page')).status === 404, '/no-such-page 404');

check(Boolean(asset), 'a page references an /_astro script');
if (asset) {
  const res = await get(asset);
  check(res.status === 200 && /immutable/.test(res.headers.get('cache-control') ?? ''), `${asset} immutable`);
}

// checkOrigin: a cross-site form post is refused before the page code runs.
const csrf = await get('/guestbook', {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: 'https://evil.example' },
  body: 'name=x&message=xxxxxxxxxxxx',
});
check(csrf.status === 403, `cross-site POST /guestbook 403 (got ${csrf.status})`);

server?.kill();
console.log(failures.length ? `\n${failures.length} failed` : '\nall passed');
process.exit(failures.length ? 1 : 0);
