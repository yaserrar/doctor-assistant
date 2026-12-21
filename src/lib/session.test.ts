import { describe, expect, it } from 'vitest';
import { createSessionToken, isValidSessionToken, safeEqual, SESSION_HOURS } from './session';

const SECRET = 'a-long-random-test-secret';

describe('session token', () => {
  it('accepts a token it signed, until it expires', async () => {
    const now = Date.UTC(2026, 11, 21, 9);
    const { token, expires } = await createSessionToken(SECRET, now);
    expect(expires.getTime() - now).toBe(SESSION_HOURS * 3_600_000);
    expect(await isValidSessionToken(token, SECRET, now + 1000)).toBe(true);
    expect(await isValidSessionToken(token, SECRET, expires.getTime() + 1)).toBe(false);
  });

  it('refuses a token signed with another secret, a tampered expiry, and garbage', async () => {
    const { token } = await createSessionToken(SECRET);
    const [expiry, mac] = token.split('.');
    expect(await isValidSessionToken(token, 'other-secret')).toBe(false);
    expect(await isValidSessionToken(`${Number(expiry) + 86_400_000}.${mac}`, SECRET)).toBe(false);
    for (const bad of [undefined, '', 'abc', '123', '.', `${expiry}.`, `x.${mac}`]) {
      expect(await isValidSessionToken(bad, SECRET)).toBe(false);
    }
  });
});

describe('safeEqual', () => {
  it('compares strings of any length', () => {
    expect(safeEqual('cabinet', 'cabinet')).toBe(true);
    expect(safeEqual('cabinet', 'cabinez')).toBe(false);
    expect(safeEqual('cabinet', 'cabine')).toBe(false);
    expect(safeEqual('', '')).toBe(true);
  });
});
