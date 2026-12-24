import { describe, it, expect } from 'vitest';
import {
  AUTH_ACCOUNTS_KEY,
  AUTH_SESSION_KEY,
  AuthError,
  PBKDF2_ITERATIONS,
  REMEMBERED_SESSION_TTL_MS,
  SESSION_TTL_MS,
  getCurrentSession,
  getCurrentUser,
  isSessionValidFor,
  listUsers,
  signIn,
  signOut,
  signUp,
  updateAccountName,
  validateEmail,
  validateName,
  validatePassword,
} from '../src/lib/auth';

const PASSWORD = 'Hekaya1234';

describe('local accounts (auth.ts)', () => {
  it('signs up, normalizes the email and stores only a salted PBKDF2 hash + session', async () => {
    const user = await signUp({
      name: '  محمد  ',
      email: ' Mohamed@Example.COM ',
      password: PASSWORD,
      remember: false,
    });

    expect(user.name).toBe('محمد');
    expect(user.email).toBe('mohamed@example.com');
    expect(user.id).toMatch(/^u-[0-9a-f]{18}$/);

    const stored = JSON.parse(localStorage.getItem(AUTH_ACCOUNTS_KEY)!) as {
      version: number;
      accounts: Array<Record<string, unknown>>;
    };
    expect(stored.version).toBe(1);
    expect(stored.accounts).toHaveLength(1);
    const account = stored.accounts[0];
    expect(account.algorithm).toBe('PBKDF2-SHA256');
    expect(account.iterations).toBe(PBKDF2_ITERATIONS);
    expect(typeof account.salt).toBe('string');
    expect((account.salt as string).length).toBeGreaterThanOrEqual(20);
    expect(typeof account.passwordHash).toBe('string');
    expect((account.passwordHash as string).length).toBeGreaterThan(30);
    expect(JSON.stringify(account)).not.toContain(PASSWORD);

    const session = getCurrentSession();
    expect(session?.user.id).toBe(user.id);
    expect(session?.session.remember).toBe(false);
    expect(session!.session.expiresAt - session!.session.createdAt).toBe(SESSION_TTL_MS);
    expect(JSON.parse(localStorage.getItem(AUTH_SESSION_KEY)!).userId).toBe(user.id);
  });

  it('never exposes salts or hashes through listUsers() or the session user', async () => {
    await signUp({ name: 'سارة', email: 'sara@example.com', password: PASSWORD });

    const [listed] = listUsers();
    expect(Object.keys(listed).sort()).toEqual(['createdAt', 'email', 'id', 'name']);
    expect(listed).not.toHaveProperty('passwordHash');
    expect(listed).not.toHaveProperty('salt');

    const current = getCurrentUser();
    expect(current).not.toBeNull();
    expect(Object.keys(current!).sort()).toEqual(['createdAt', 'email', 'id', 'name']);
  });

  it('validates input and rejects duplicate emails (case-insensitive)', async () => {
    await signUp({ name: 'سارة', email: 'sara@example.com', password: PASSWORD });

    await expect(
      signUp({ name: 'تاني', email: '  SARA@Example.com', password: PASSWORD }),
    ).rejects.toMatchObject({ code: 'email_taken' });
    await expect(
      signUp({ name: 'أ', email: 'new@example.com', password: PASSWORD }),
    ).rejects.toMatchObject({ code: 'invalid_name' });
    await expect(
      signUp({ name: 'أحمد', email: 'not-an-email', password: PASSWORD }),
    ).rejects.toMatchObject({ code: 'invalid_email' });
    await expect(
      signUp({ name: 'أحمد', email: 'new@example.com', password: 'short1' }),
    ).rejects.toMatchObject({ code: 'weak_password' });
    await expect(
      signUp({ name: 'أحمد', email: 'new@example.com', password: 'onlyletters' }),
    ).rejects.toMatchObject({ code: 'weak_password' });

    expect(listUsers()).toHaveLength(1);

    expect(validateName('')).not.toBeNull();
    expect(validateName('محمد')).toBeNull();
    expect(validateEmail('x@y.co')).toBeNull();
    expect(validateEmail('bad')).not.toBeNull();
    expect(validatePassword('Abcdefg1')).toBeNull();
    expect(validatePassword('abcdefgh')).not.toBeNull();
  });

  it('signs out, rejects wrong credentials and signs back in with the remembered TTL', async () => {
    const user = await signUp({ name: 'سارة', email: 'sara@example.com', password: PASSWORD });
    signOut();
    expect(getCurrentUser()).toBeNull();
    expect(localStorage.getItem(AUTH_SESSION_KEY)).toBeNull();

    await expect(
      signIn({ email: 'sara@example.com', password: 'WrongPass99' }),
    ).rejects.toMatchObject({ code: 'invalid_credentials' });
    await expect(
      signIn({ email: 'nobody@example.com', password: PASSWORD }),
    ).rejects.toMatchObject({ code: 'invalid_credentials' });
    expect(getCurrentUser()).toBeNull();

    const again = await signIn({ email: ' SARA@example.com ', password: PASSWORD, remember: true });
    expect(again.id).toBe(user.id);
    expect(again).not.toHaveProperty('passwordHash');
    const session = getCurrentSession()!;
    expect(session.user.id).toBe(user.id);
    expect(session.session.remember).toBe(true);
    expect(session.session.expiresAt - session.session.createdAt).toBe(REMEMBERED_SESSION_TTL_MS);
    expect(REMEMBERED_SESSION_TTL_MS).toBeGreaterThan(SESSION_TTL_MS);
    expect(isSessionValidFor(user.id)).toBe(true);
    expect(isSessionValidFor('u-someone-else')).toBe(false);
  });

  it('drops expired sessions and sessions whose account no longer exists', async () => {
    const user = await signUp({ name: 'سارة', email: 'sara@example.com', password: PASSWORD });

    const session = JSON.parse(localStorage.getItem(AUTH_SESSION_KEY)!) as Record<string, unknown>;
    localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify({ ...session, expiresAt: Date.now() - 1000 }));
    expect(getCurrentUser()).toBeNull();
    expect(localStorage.getItem(AUTH_SESSION_KEY)).toBeNull();

    await signIn({ email: 'sara@example.com', password: PASSWORD });
    expect(getCurrentUser()?.id).toBe(user.id);

    const accounts = JSON.parse(localStorage.getItem(AUTH_ACCOUNTS_KEY)!) as {
      accounts: Array<{ id: string }>;
    };
    localStorage.setItem(
      AUTH_ACCOUNTS_KEY,
      JSON.stringify({ ...accounts, accounts: accounts.accounts.filter((a) => a.id !== user.id) }),
    );
    expect(getCurrentUser()).toBeNull();
    expect(localStorage.getItem(AUTH_SESSION_KEY)).toBeNull();
  });

  it('keeps the account display name in sync and wraps failures in AuthError', async () => {
    const user = await signUp({ name: 'سارة', email: 'sara@example.com', password: PASSWORD });

    expect(updateAccountName(user.id, 'أ')).toBeNull();
    expect(updateAccountName('u-missing', 'اسم جديد')).toBeNull();
    expect(updateAccountName(user.id, 'سارة أحمد')?.name).toBe('سارة أحمد');
    expect(listUsers()[0].name).toBe('سارة أحمد');

    await expect(signIn({ email: 'nobody@example.com', password: 'x' })).rejects.toBeInstanceOf(AuthError);
  });
});
