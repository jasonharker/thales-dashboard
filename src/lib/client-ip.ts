import { isIP } from 'node:net';

/**
 * Real client IP. Traffic arrives Cloudflare -> cloudflared -> Traefik, so the socket
 * address is always cluster-internal: prefer CF-Connecting-IP, then the first
 * X-Forwarded-For hop, then the socket.
 */
export function clientIp(headers: Headers, socketAddress: () => string): string {
  let socket = '';
  try { socket = socketAddress(); } catch { /* adapter gave no address */ }
  const candidates = [
    headers.get('cf-connecting-ip') ?? '',
    (headers.get('x-forwarded-for') ?? '').split(',')[0].trim(),
    socket,
  ];
  return candidates.find((ip) => isIP(ip) !== 0) ?? 'Unknown';
}
