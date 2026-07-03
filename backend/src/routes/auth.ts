import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import {
  createUserToken,
  hashPassword,
  isValidPassword,
  isValidUsername,
  normalizeUsername,
  verifyPassword,
  verifyUserToken,
} from '../lib/userAuth.js';
import { checkRateLimit, resetRateLimit } from '../lib/rateLimit.js';

export const authRouter = Router();

function publicUser(user: { id: string; username?: string | null; displayName?: string | null; isRegistered?: boolean }) {
  return {
    id: user.id,
    username: user.username ?? null,
    displayName: user.displayName ?? user.username ?? null,
    isRegistered: Boolean(user.isRegistered),
  };
}

function getClientKey(req: any, username: string) {
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  return `user:${ip}:${username || 'empty'}`;
}

authRouter.post('/register', async (req, res) => {
  const username = normalizeUsername(String(req.body?.username ?? ''));
  const password = String(req.body?.password ?? '');
  const displayName = String(req.body?.displayName ?? username).trim().slice(0, 40) || username;
  const anonymousUserId = String(req.body?.anonymousUserId ?? req.header('x-anonymous-user-id') ?? '').trim();

  if (!isValidUsername(username)) {
    return res.status(400).json({ message: '用户名需为 3-32 位，可使用字母、数字、下划线、点、横线或 @' });
  }

  if (!isValidPassword(password)) {
    return res.status(400).json({ message: '密码长度需为 6-128 位' });
  }

  const id = anonymousUserId || `user_${randomUUID()}`;

  try {
    const user = await prisma.anonymousUser.upsert({
      where: { id },
      update: {
        username,
        displayName,
        passwordHash: hashPassword(password),
        isRegistered: true,
        registeredAt: new Date(),
        lastActiveAt: new Date(),
      },
      create: {
        id,
        username,
        displayName,
        passwordHash: hashPassword(password),
        isRegistered: true,
        registeredAt: new Date(),
      },
    });

    const token = createUserToken(user);
    return res.status(201).json({ token, user: publicUser(user) });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return res.status(409).json({ message: '用户名已被注册' });
    }
    throw error;
  }
});

authRouter.post('/login', async (req, res) => {
  const username = normalizeUsername(String(req.body?.username ?? ''));
  const password = String(req.body?.password ?? '');
  const key = getClientKey(req, username);
  const limit = checkRateLimit(key);

  if (!limit.allowed) {
    return res.status(429).json({
      message: '登录失败次数过多，请稍后再试',
      retryAfterSeconds: Math.ceil(limit.retryAfterMs / 1000),
    });
  }

  const user = await prisma.anonymousUser.findUnique({ where: { username } });
  if (!user?.isRegistered || !verifyPassword(password, user.passwordHash)) {
    return res.status(401).json({ message: '用户名或密码错误' });
  }

  resetRateLimit(key);
  await prisma.anonymousUser.update({ where: { id: user.id }, data: { lastActiveAt: new Date() } });
  const token = createUserToken(user);
  res.json({ token, user: publicUser(user) });
});

authRouter.get('/me', async (req, res) => {
  const auth = req.header('authorization') ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!token) return res.json({ user: null });

  try {
    const payload = verifyUserToken(token);
    const user = await prisma.anonymousUser.findUnique({ where: { id: payload.userId } });
    if (!user?.isRegistered) return res.json({ user: null });
    return res.json({ user: publicUser(user) });
  } catch {
    return res.status(401).json({ message: '登录已失效，请重新登录' });
  }
});
