import { defineConfig } from 'astro/config';
import node from '@astrojs/node';

export default defineConfig({
  site: 'https://thales.jasonharker.com',
  // Every page reads the database (nav status pill, overview guestbook excerpt), so render on demand.
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  // Keep scripts and assets as files, never inlined, so the CSP can drop 'unsafe-inline' later.
  vite: { build: { assetsInlineLimit: 0 } },
});
