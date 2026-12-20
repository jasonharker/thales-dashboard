import { defineConfig } from 'astro/config';
import node from '@astrojs/node';

export default defineConfig({
  site: 'https://thales.jasonharker.com',
  // Every page reads the database (nav status pill, overview guestbook excerpt), so render on demand.
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  // TLS ends at Cloudflare, so the server sees http://. With allowedDomains set, Astro trusts
  // X-Forwarded-Proto (set by cloudflared, trusted by Traefik's web entrypoint), making Astro.url
  // https://<Host>. checkOrigin (on by default) then requires the browser's Origin to equal it:
  // without this every real POST is a 403, and a cross-site Origin always is.
  security: {
    allowedDomains: [
      { hostname: 'thales.jasonharker.com', protocol: 'https' },
      { hostname: 'testing.jasonharker.com', protocol: 'https' },
    ],
  },
  // Keep scripts and assets as files, never inlined, so the CSP can drop 'unsafe-inline' later.
  // noExternal bundles every server dependency into dist/server, so the runtime image needs no
  // node_modules (192 MB of mostly build toolchain otherwise).
  vite: { build: { assetsInlineLimit: 0 }, ssr: { noExternal: true } },
});
