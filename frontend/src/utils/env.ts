export function getApiBaseUrl() {
  const value = import.meta.env.VITE_API_BASE_URL?.trim();
  if (value) return value;
  return 'http://localhost:3000/api';
}
