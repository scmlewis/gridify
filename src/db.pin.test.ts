import { describe, it, expect, beforeEach } from 'vitest';
import { db, setPin, removePin, checkPin, isLockEnabled } from './db';

async function resetProfile() {
  await db.table('userProfile').clear();
}

beforeEach(resetProfile);

async function legacyHash(pin: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pin + 'gridify-salt-v1'));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

describe('PIN storage', () => {
  it('stores a salted PBKDF2 hash, never the PIN itself', async () => {
    await setPin('246810');
    const profile = await db.table('userProfile').get('default');
    expect(profile.lockEnabled).toBe(true);
    expect(profile.pinHash).not.toContain('246810');
    expect(typeof profile.pinSalt).toBe('string');
    expect(profile.pinSalt.length).toBeGreaterThan(0);
  });

  it('uses a different salt each time the same PIN is set', async () => {
    await setPin('246810');
    const first = (await db.table('userProfile').get('default')).pinSalt;
    await setPin('246810');
    const second = (await db.table('userProfile').get('default')).pinSalt;
    expect(first).not.toBe(second);
  });

  it('removePin disables the lock and clears the hash', async () => {
    await setPin('246810');
    await removePin();
    expect(await isLockEnabled()).toBe(false);
    expect(await checkPin('000000')).toEqual({ ok: true, retryAfterMs: 0 });
  });
});

describe('PIN verification and lockout', () => {
  it('accepts the right PIN and rejects a wrong one', async () => {
    await setPin('246810');
    expect((await checkPin('246810')).ok).toBe(true);
    expect((await checkPin('246811')).ok).toBe(false);
  });

  it('allows four wrong guesses without a lockout', async () => {
    await setPin('246810');
    for (let i = 0; i < 4; i++) {
      const r = await checkPin('000001');
      expect(r.ok).toBe(false);
      expect(r.retryAfterMs).toBe(0);
    }
  });

  it('locks out after five consecutive failures, even for the correct PIN', async () => {
    await setPin('246810');
    let last = { ok: false, retryAfterMs: 0 };
    for (let i = 0; i < 5; i++) last = await checkPin('000001');
    expect(last.ok).toBe(false);
    expect(last.retryAfterMs).toBeGreaterThan(0);
    expect(last.retryAfterMs).toBeLessThanOrEqual(30_000);

    const whileLocked = await checkPin('246810');
    expect(whileLocked.ok).toBe(false);
    expect(whileLocked.retryAfterMs).toBeGreaterThan(0);
  });

  it('resets the failure counter after a successful unlock once the lockout has passed', async () => {
    await setPin('246810');
    for (let i = 0; i < 3; i++) await checkPin('000001');
    // Pretend the lockout window has passed and the next PIN is correct.
    await db.table('userProfile').update('default', { pinLockedUntil: 0 });
    expect((await checkPin('246810')).ok).toBe(true);
    const profile = await db.table('userProfile').get('default');
    expect(profile.pinFailures).toBe(0);
  });

  it('doubles the lockout window on each further failure, capped at 15 minutes', async () => {
    await setPin('246810');
    for (let i = 0; i < 5; i++) await checkPin('000001');
    // Expire the lock and fail again: the 6th failure gives a 60s window.
    await db.table('userProfile').update('default', { pinLockedUntil: 0 });
    const sixth = await checkPin('000001');
    expect(sixth.retryAfterMs).toBeGreaterThan(30_000);
    expect(sixth.retryAfterMs).toBeLessThanOrEqual(60_000);
  });
});

describe('legacy PIN migration', () => {
  it('verifies a pre-v9 PIN and upgrades it to the salted format on success', async () => {
    await db.table('userProfile').put({
      id: 'default',
      xp: 0,
      level: 1,
      achievements: [],
      createdAt: new Date().toISOString(),
      onboardingCompleted: true,
      categories: [],
      lockEnabled: true,
      pinHash: await legacyHash('135790'),
    });

    expect((await checkPin('135790')).ok).toBe(true);

    const upgraded = await db.table('userProfile').get('default');
    expect(typeof upgraded.pinSalt).toBe('string');
    expect(upgraded.pinHash).not.toBe(await legacyHash('135790'));
    expect((await checkPin('135790')).ok).toBe(true);
    expect((await checkPin('000000')).ok).toBe(false);
  });
});
