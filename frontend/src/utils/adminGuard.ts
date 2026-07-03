import { getAdminToken } from './adminAuth';

export function hasAdminAccess() {
  return Boolean(getAdminToken());
}
