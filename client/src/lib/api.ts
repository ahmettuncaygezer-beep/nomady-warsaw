export async function api<T = unknown>(url: string, options: RequestInit = {}): Promise<T> {
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers: Record<string, string> = isFormData
    ? { ...(options.headers as Record<string, string> || {}) }
    : { 'Content-Type': 'application/json', ...(options.headers as Record<string, string> || {}) };

  const resp = await fetch(url, {
    credentials: 'include',
    ...options,
    headers,
  });

  const contentType = resp.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await resp.json() : await resp.text();
  if (!resp.ok) {
    const msg = typeof data === 'object' && data && 'error' in data ? String(data.error) : `Request failed (${resp.status})`;
    const code = typeof data === 'object' && data && 'code' in data ? String(data.code) : undefined;
    throw Object.assign(new Error(msg), { code, status: resp.status, data });
  }
  return data as T;
}
