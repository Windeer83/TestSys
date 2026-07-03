const KEY = 'question_app_anonymous_user_id:v2';
const LEGACY_KEYS = ['question_app_anonymous_user_id', 'anonymous_user_id'];

function createId() {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `anon_${crypto.randomUUID()}`;
  }
  return `anon_${Math.random().toString(36).slice(2)}_${Date.now()}`;
}

export function getAnonymousUserId() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) return saved;

    for (const legacyKey of LEGACY_KEYS) {
      const legacy = localStorage.getItem(legacyKey);
      if (legacy) {
        localStorage.setItem(KEY, legacy);
        return legacy;
      }
    }

    const id = createId();
    localStorage.setItem(KEY, id);
    return id;
  } catch {
    return createId();
  }
}

export function setAnonymousUserId(userId: string) {
  try {
    localStorage.setItem(KEY, userId);
  } catch {
    // ignore
  }
}

export function clearLegacyAnonymousUserIds() {
  try {
    for (const legacyKey of LEGACY_KEYS) localStorage.removeItem(legacyKey);
  } catch {
    // ignore
  }
}
