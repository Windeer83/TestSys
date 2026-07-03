import axios from 'axios';
import { getAdminToken } from '../utils/adminAuth';

function resolveBaseURL() {
  const raw = import.meta.env.VITE_API_BASE_URL?.trim();
  if (!raw) return '/api';

  if (raw.startsWith('/')) return raw.replace(/\/$/, '');

  try {
    const url = new URL(raw);
    return `${url.origin}${url.pathname}`.replace(/\/$/, '');
  } catch {
    console.warn('Invalid VITE_API_BASE_URL, falling back to /api');
    return '/api';
  }
}

function getAnonymousUserId() {
  const storageKey = 'question_app_anonymous_user_id';
  let userId = localStorage.getItem(storageKey);

  if (!userId) {
    userId = crypto.randomUUID();
    localStorage.setItem(storageKey, userId);
  }

  return userId;
}

export const api = axios.create({
  baseURL: resolveBaseURL(),
  timeout: 60000,
});

api.interceptors.request.use((config) => {
  config.headers = config.headers ?? {};
  config.headers['x-anonymous-user-id'] = getAnonymousUserId();
  const adminToken = getAdminToken();
  const url = String(config.url ?? '');
  if (adminToken && url.startsWith('/admin')) config.headers['x-admin-token'] = adminToken;
  return config;
});
