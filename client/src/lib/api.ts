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
  const isJson = contentType.includes('application/json');
  const method = String(options.method || 'GET').toUpperCase();

  if ((resp.status === 404 || (method !== 'GET' && resp.status === 405)) && !isJson && url.startsWith('/api/')) {
    if (method === 'GET') {
      const { resolveStaticPreviewGet } = await import('./previewFallback');
      const fallback = await resolveStaticPreviewGet(url);
      if (fallback.matched) {
        return fallback.data as T;
      }
    } else {
      throw Object.assign(
        new Error('Preview mode only — connect the live backend server to sign in, list items, or checkout.'),
        { code: 'PREVIEW_READ_ONLY', status: 503 }
      );
    }
  }

  const data = isJson ? await resp.json() : await resp.text();
  if (!resp.ok) {
    const msg = typeof data === 'object' && data && 'error' in data ? String(data.error) : `Request failed (${resp.status})`;
    const code = typeof data === 'object' && data && 'code' in data ? String(data.code) : undefined;
    throw Object.assign(new Error(msg), { code, status: resp.status, data });
  }
  return data as T;
}
