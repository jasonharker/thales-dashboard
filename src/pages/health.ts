import type { APIRoute } from 'astro';

// Liveness only: a database outage shows as the nav pill, not a restart loop.
export const GET: APIRoute = () => new Response('healthy\n', { headers: { 'Content-Type': 'text/plain' } });
