import axios from 'axios';
import { getAdminToken } from '../utils/adminAuth';
import { getAnonymousUserId } from '../utils/anonymousUser';
import { getUserToken } from '../utils/auth';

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

export const api = axios.create({
  baseURL: resolveBaseURL(),
  timeout: 60000,
});

api.interceptors.request.use((config) => {
  config.headers = config.headers ?? {};
  config.headers['x-anonymous-user-id'] = getAnonymousUserId();
  const url = String(config.url ?? '');
  const isAdminApi = url.startsWith('/admin/');

  if (isAdminApi) {
    const adminToken = getAdminToken();
    if (adminToken) {
      config.headers.Authorization = `Bearer ${adminToken}`;
      config.headers['x-admin-token'] = adminToken;
    }
    return config;
  }

  const userToken = getUserToken();
  if (userToken) config.headers.Authorization = `Bearer ${userToken}`;
  return config;
});
