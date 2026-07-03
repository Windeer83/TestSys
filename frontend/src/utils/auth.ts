import { getAnonymousUserId, setAnonymousUserId } from './anonymousUser';

const TOKEN_KEY = 'question_app_user_token:v1';
const USER_KEY = 'question_app_user:v1';

export type CurrentUser = {
  id: string;
  username: string | null;
  displayName: string | null;
  isRegistered: boolean;
};

export function getUserToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? '';
  } catch {
    return '';
  }
}

export function getCurrentUser(): CurrentUser | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) as CurrentUser : null;
  } catch {
    return null;
  }
}

export function setSession(token: string, user: CurrentUser) {
  try {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    setAnonymousUserId(user.id);
    window.dispatchEvent(new Event('user-session-change'));
  } catch {
    // ignore
  }
}

export function clearSession() {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    window.dispatchEvent(new Event('user-session-change'));
  } catch {
    // ignore
  }
}

export function getRegisterIdentity() {
  return getAnonymousUserId();
}
