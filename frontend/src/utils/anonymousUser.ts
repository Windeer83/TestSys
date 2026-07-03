const KEY = 'anonymous_user_id';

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
    const id = createId();
    localStorage.setItem(KEY, id);
    return id;
  } catch {
    return createId();
  }
}
