import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';

const HASH_ITERATIONS = 120_000;
const HASH_KEY_LENGTH = 32;
const HASH_DIGEST = 'sha256';
const USER_JWT_SECRET = process.env.USER_JWT_SECRET || process.env.JWT_SECRET;

if (!USER_JWT_SECRET) {
  console.warn('[auth] JWT_SECRET is not set; using a development-only fallback secret.');
}

function getSecret() {
  return USER_JWT_SECRET || 'development-only-user-secret';
}

export function normalizeUsername(username: string) {
  return username.trim().toLowerCase();
}

export function isValidUsername(username: string) {
  return /^[a-z0-9_@.-]{3,32}$/.test(username);
}

export function isValidPassword(password: string) {
  return password.length >= 6 && password.length <= 128;
}

export function hashPassword(password: string) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(password, salt, HASH_ITERATIONS, HASH_KEY_LENGTH, HASH_DIGEST).toString('hex');
  return `pbkdf2$${HASH_ITERATIONS}$${salt}$${hash}`;
}

export function verifyPassword(password: string, storedHash?: string | null) {
  if (!storedHash) return false;
  const [scheme, iterationsText, salt, hash] = storedHash.split('$');
  if (scheme !== 'pbkdf2' || !iterationsText || !salt || !hash) return false;

  const iterations = Number(iterationsText);
  if (!Number.isFinite(iterations) || iterations <= 0) return false;

  const actual = crypto.pbkdf2Sync(password, salt, iterations, HASH_KEY_LENGTH, HASH_DIGEST);
  const expected = Buffer.from(hash, 'hex');
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

export function createUserToken(user: { id: string; username?: string | null }) {
  return jwt.sign(
    { sub: user.id, username: user.username, role: 'user' },
    getSecret(),
    { expiresIn: '30d' }
  );
}

export function verifyUserToken(token: string) {
  const payload = jwt.verify(token, getSecret()) as {
    sub?: string;
    username?: string;
    role?: string;
  };

  if (payload.role !== 'user' || !payload.sub) {
    throw new Error('Invalid user token');
  }

  return { userId: payload.sub, username: payload.username };
}
