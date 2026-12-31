import { FUNCTIONS_URL, supabase, SUPABASE_URL } from './supabase';

async function call<T>(
  fn: 'admin' | 'storefront' | 'checkout',
  path: string,
  opts: { method?: string; body?: unknown; idempotencyKey?: string } = {}
): Promise<T> {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token ?? import.meta.env.VITE_SUPABASE_ANON_KEY;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
  if (opts.idempotencyKey) headers['Idempotency-Key'] = opts.idempotencyKey;
  const res = await fetch(`${FUNCTIONS_URL}/${fn}${path}`, {
    method: opts.method ?? 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((payload as { error?: string }).error ?? `Request failed (${res.status})`);
  }
  return payload as T;
}

export const api = {
  admin: {
    get: <T>(path: string) => call<T>('admin', path),
    post: <T>(path: string, body?: unknown, key?: string) => call<T>('admin', path, { method: 'POST', body, idempotencyKey: key }),
    patch: <T>(path: string, body?: unknown) => call<T>('admin', path, { method: 'PATCH', body }),
    delete: <T>(path: string) => call<T>('admin', path, { method: 'DELETE' }),
  },
  storefront: {
    get: <T>(path: string) => call<T>('storefront', path),
  },
  checkout: {
    post: <T>(body: unknown, idempotencyKey?: string) => call<T>('checkout', '', { method: 'POST', body, idempotencyKey }),
  },
};

export const MEDIA_BASE = `${SUPABASE_URL}/storage/v1/object/public/product-images/`;
export const mediaUrl = (path: string | null | undefined) => (path ? `${MEDIA_BASE}${path}` : '');
