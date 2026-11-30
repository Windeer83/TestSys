export async function api<T>(path: string, data?: unknown, method = 'POST'): Promise<T> {
  const response = await fetch(`/api${path}`, { method: data === undefined ? 'GET' : method, headers: data === undefined ? {} : { 'Content-Type': 'application/json' }, body: data === undefined ? undefined : JSON.stringify(data), credentials: 'same-origin', cache: path === '/bank' ? 'no-cache' : 'default' });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || '连接失败，请重试');
  return result;
}
export const verificationLabels = { system: '原题库答案', web_supported: '有来源支持', reasoned: '推定答案', question_issue: '题目存在歧义' };
export function downloadJSON(data: unknown, filename: string) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
