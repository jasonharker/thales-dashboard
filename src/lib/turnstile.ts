const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

/** Public widget key; the widget renders only when it is set. */
export const turnstileSiteKey = (): string => process.env.TURNSTILE_SITEKEY ?? '';

/**
 * Verify a Turnstile response token server-side.
 * Skipped (true) when TURNSTILE_SECRET is unset, so the form works before keys are deployed.
 * Fails closed on timeout or network error: a spam gate that opens on outage is no gate.
 */
export async function verifyTurnstile(token: string, remoteip: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET ?? '';
  if (secret === '') return true;
  if (token === '') return false;
  try {
    const res = await fetch(SITEVERIFY, {
      method: 'POST',
      body: new URLSearchParams({ secret, response: token, remoteip }),
      signal: AbortSignal.timeout(5000),
    });
    const result = (await res.json()) as { success?: boolean };
    return result.success === true;
  } catch (e) {
    console.error('Turnstile: siteverify request failed:', (e as Error).message);
    return false;
  }
}
