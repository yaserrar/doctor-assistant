/**
 * Back-office session: a cookie holding `<expiry>.<HMAC-SHA256(expiry)>`, signed with BACKOFFICE_SESSION_SECRET.
 * Web Crypto only, so the same code runs in src/proxy.ts and in the login Server Action. Nothing secret is
 * stored in the cookie; changing the secret signs everyone out.
 */
export const SESSION_COOKIE = 'cabinet_session';
export const SESSION_HOURS = 12;

const encoder = new TextEncoder();

async function sign(value: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
  ]);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(value)));
  return Array.from(mac, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function createSessionToken(secret: string, now = Date.now()): Promise<{ token: string; expires: Date }> {
  const expires = new Date(now + SESSION_HOURS * 3_600_000);
  const value = String(expires.getTime());
  return { token: `${value}.${await sign(value, secret)}`, expires };
}

export async function isValidSessionToken(
  token: string | undefined,
  secret: string,
  now = Date.now(),
): Promise<boolean> {
  if (!token) return false;
  const [value, mac] = token.split('.');
  if (!value || !mac || !/^\d+$/.test(value) || Number(value) < now) return false;
  return safeEqual(mac, await sign(value, secret));
}

/** Compares without stopping at the first difference, so timing does not reveal how much matched. */
export function safeEqual(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}
