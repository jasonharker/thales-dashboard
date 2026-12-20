import { defineMiddleware } from 'astro:middleware';

// Old PHP URLs, kept alive for bookmarks and search results. Query strings carry over (guestbook ?page=).
const LEGACY: Record<string, string> = {
  '/index.php': '/',
  '/infrastructure.php': '/infrastructure',
  '/kubernetes.php': '/kubernetes',
  '/topology.php': '/topology',
  '/guestbook.php': '/guestbook',
  '/homelab.php': '/infrastructure',
};

// Everything is bundled and served from 'self', so scripts need no CDN and no 'unsafe-inline'.
// Styles keep 'unsafe-inline' for the style="" attributes ported from the PHP templates.
const CSP = [
  "default-src 'self'",
  "script-src 'self' https://challenges.cloudflare.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data:",
  "connect-src 'self'",
  'frame-src https://challenges.cloudflare.com',
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

export const onRequest = defineMiddleware(async (ctx, next) => {
  const to = LEGACY[ctx.url.pathname];
  if (to) return new Response(null, { status: 301, headers: { Location: to + ctx.url.search } });

  const res = await next();
  const h = res.headers;
  h.set('X-Frame-Options', 'DENY');
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  h.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (ctx.request.headers.get('x-forwarded-proto') === 'https') {
    h.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  // Dev injects inline Vite scripts; the policy applies to the built server only.
  if (import.meta.env.PROD) h.set('Content-Security-Policy', CSP);
  // Pages read the database on every request. Hashed /_astro assets never reach middleware.
  if (!h.has('Cache-Control')) h.set('Cache-Control', 'no-store');
  return res;
});
