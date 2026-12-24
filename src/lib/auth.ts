/**
 * Local-only account layer for Hekaya.
 *
 * There is no backend or identity provider in this project, so accounts are
 * stored on this device only. Passwords are never stored in clear text: each
 * account keeps a random salt + PBKDF2-SHA-256 derived hash (WebCrypto) and the
 * session token is just a local expiry record.
 *
 * SECURITY LIMITS (documented in the UI + README):
 * - Data is scoped per account in localStorage, not encrypted at rest.
 * - Anyone with access to this browser profile / devtools can read the data.
 * - Accounts do not sync across devices and cannot be recovered if storage is
 *   cleared. Export a JSON backup to move a library.
 */

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  createdAt: number;
}

export interface AuthSession {
  userId: string;
  createdAt: number;
  expiresAt: number;
  remember: boolean;
}

export type AuthErrorCode =
  | 'invalid_name'
  | 'invalid_email'
  | 'weak_password'
  | 'email_taken'
  | 'invalid_credentials'
  | 'storage_unavailable'
  | 'crypto_unavailable';

export class AuthError extends Error {
  code: AuthErrorCode;
  constructor(code: AuthErrorCode, message: string) {
    super(message);
    this.name = 'AuthError';
    this.code = code;
  }
}

interface StoredAccount extends AuthUser {
  algorithm: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  passwordHash: string;
}

interface AccountsFile {
  version: 1;
  accounts: StoredAccount[];
}

export const AUTH_ACCOUNTS_KEY = 'hekaya:auth:accounts:v1';
export const AUTH_SESSION_KEY = 'hekaya:auth:session:v1';

export const PBKDF2_ITERATIONS = 150_000;
/** Non-remembered sessions last 7 days on this device; remembered ones 30 days. */
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const REMEMBERED_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const MIN_PASSWORD_LENGTH = 8;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function hasStorage(): boolean {
  try {
    return typeof localStorage !== 'undefined';
  } catch {
    return false;
  }
}

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    throw new AuthError('storage_unavailable', 'المتصفح مش بيسمح بحفظ الحساب (التخزين المحلي مقفول أو مليان).');
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi?.getRandomValues) {
    throw new AuthError('crypto_unavailable', 'المتصفح ده مش بيدعم التشفير الآمن المطلوب لحسابك.');
  }
  cryptoApi.getRandomValues(bytes);
  return bytes;
}

function getSubtle(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new AuthError('crypto_unavailable', 'المتصفح ده مش بيدعم التشفير الآمن المطلوب لحسابك. افتح الموقع على HTTPS أو localhost.');
  }
  return subtle;
}

function newId(): string {
  const bytes = randomBytes(9);
  return `u-${Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function derivePasswordHash(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const subtle = getSubtle();
  const keyMaterial = await subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations },
    keyMaterial,
    256,
  );
  return new Uint8Array(bits);
}

function toPublicUser(account: StoredAccount): AuthUser {
  return { id: account.id, name: account.name, email: account.email, createdAt: account.createdAt };
}

function readAccounts(): StoredAccount[] {
  const file = readJson<AccountsFile>(AUTH_ACCOUNTS_KEY);
  if (!file || !Array.isArray(file.accounts)) return [];
  return file.accounts.filter(
    (account): account is StoredAccount =>
      Boolean(account) &&
      typeof account.id === 'string' &&
      typeof account.email === 'string' &&
      typeof account.name === 'string' &&
      typeof account.salt === 'string' &&
      typeof account.passwordHash === 'string' &&
      typeof account.iterations === 'number',
  );
}

function writeAccounts(accounts: StoredAccount[]): void {
  const file: AccountsFile = { version: 1, accounts };
  writeJson(AUTH_ACCOUNTS_KEY, file);
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function validateName(name: string): string | null {
  const clean = name.trim();
  if (clean.length < 2) return 'اكتب اسم من حرفين على الأقل.';
  if (clean.length > 30) return 'الاسم أطول من 30 حرف.';
  return null;
}

export function validateEmail(email: string): string | null {
  const clean = normalizeEmail(email);
  if (!clean) return 'اكتب إيميلك.';
  if (clean.length > 120 || !EMAIL_PATTERN.test(clean)) return 'اكتب إيميل صحيح (مثلاً name@example.com).';
  return null;
}

export function validatePassword(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) return `كلمة السر لازم تكون ${MIN_PASSWORD_LENGTH} حروف على الأقل.`;
  if (password.length > 200) return 'كلمة السر طويلة جدًا.';
  if (!/[A-Za-z\u0600-\u06FF]/.test(password) || !/\d/.test(password)) {
    return 'كلمة السر لازم تحتوي على حرف ورقم على الأقل.';
  }
  return null;
}

function writeSession(userId: string, remember: boolean): AuthSession {
  const now = Date.now();
  const session: AuthSession = {
    userId,
    createdAt: now,
    expiresAt: now + (remember ? REMEMBERED_SESSION_TTL_MS : SESSION_TTL_MS),
    remember,
  };
  writeJson(AUTH_SESSION_KEY, session);
  return session;
}

function readSession(): AuthSession | null {
  const raw = readJson<AuthSession>(AUTH_SESSION_KEY);
  if (!raw || typeof raw.userId !== 'string' || typeof raw.expiresAt !== 'number') return null;
  if (raw.expiresAt <= Date.now()) {
    try {
      localStorage.removeItem(AUTH_SESSION_KEY);
    } catch {
      /* ignore */
    }
    return null;
  }
  return {
    userId: raw.userId,
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
    expiresAt: raw.expiresAt,
    remember: Boolean(raw.remember),
  };
}

/** Public list of local accounts (never exposes salts or hashes). */
export function listUsers(): AuthUser[] {
  if (!hasStorage()) return [];
  return readAccounts().map(toPublicUser);
}

/** Active session + its account, or null when signed out/expired. */
export function getCurrentSession(): { user: AuthUser; session: AuthSession } | null {
  if (!hasStorage()) return null;
  const session = readSession();
  if (!session) return null;
  const account = readAccounts().find((candidate) => candidate.id === session.userId);
  if (!account) {
    try {
      localStorage.removeItem(AUTH_SESSION_KEY);
    } catch {
      /* ignore */
    }
    return null;
  }
  return { user: toPublicUser(account), session };
}

export function getCurrentUser(): AuthUser | null {
  return getCurrentSession()?.user ?? null;
}

export async function signUp(input: { name: string; email: string; password: string; remember?: boolean }): Promise<AuthUser> {
  if (!hasStorage()) {
    throw new AuthError('storage_unavailable', 'التخزين المحلي مش متاح في المتصفح ده.');
  }
  const nameError = validateName(input.name);
  if (nameError) throw new AuthError('invalid_name', nameError);
  const emailError = validateEmail(input.email);
  if (emailError) throw new AuthError('invalid_email', emailError);
  const passwordError = validatePassword(input.password);
  if (passwordError) throw new AuthError('weak_password', passwordError);

  const email = normalizeEmail(input.email);
  const accounts = readAccounts();
  if (accounts.some((account) => account.email === email)) {
    throw new AuthError('email_taken', 'فيه حساب مسجّل بالإيميل ده على الجهاز. جرّب تسجّل الدخول.');
  }

  const salt = randomBytes(16);
  const iterations = PBKDF2_ITERATIONS;
  const hash = await derivePasswordHash(input.password, salt, iterations);
  const account: StoredAccount = {
    id: newId(),
    name: input.name.trim(),
    email,
    createdAt: Date.now(),
    algorithm: 'PBKDF2-SHA256',
    iterations,
    salt: bytesToBase64(salt),
    passwordHash: bytesToBase64(hash),
  };
  writeAccounts([...accounts, account]);
  writeSession(account.id, input.remember ?? true);
  return toPublicUser(account);
}

export async function signIn(input: { email: string; password: string; remember?: boolean }): Promise<AuthUser> {
  if (!hasStorage()) {
    throw new AuthError('storage_unavailable', 'التخزين المحلي مش متاح في المتصفح ده.');
  }
  const email = normalizeEmail(input.email);
  const account = readAccounts().find((candidate) => candidate.email === email);
  if (!account) {
    // Perform a dummy derivation so a missing account is not trivially faster.
    await derivePasswordHash(input.password, randomBytes(16), PBKDF2_ITERATIONS).catch(() => undefined);
    throw new AuthError('invalid_credentials', 'الإيميل أو كلمة السر مش صح.');
  }
  const salt = base64ToBytes(account.salt);
  const candidate = await derivePasswordHash(input.password, salt, account.iterations);
  const expected = base64ToBytes(account.passwordHash);
  if (!constantTimeEqual(candidate, expected)) {
    throw new AuthError('invalid_credentials', 'الإيميل أو كلمة السر مش صح.');
  }
  writeSession(account.id, input.remember ?? true);
  return toPublicUser(account);
}

export function signOut(): void {
  try {
    localStorage.removeItem(AUTH_SESSION_KEY);
  } catch {
    /* ignore */
  }
}

/** Keep the account display name in sync with the library profile name. */
export function updateAccountName(userId: string, name: string): AuthUser | null {
  if (validateName(name)) return null;
  const accounts = readAccounts();
  const index = accounts.findIndex((account) => account.id === userId);
  if (index === -1) return null;
  const updated: StoredAccount = { ...accounts[index], name: name.trim() };
  const next = [...accounts];
  next[index] = updated;
  writeAccounts(next);
  return toPublicUser(updated);
}

/** Renew/expire check used by the provider's session watcher. */
export function isSessionValidFor(userId: string): boolean {
  const current = getCurrentSession();
  return Boolean(current && current.user.id === userId);
}
