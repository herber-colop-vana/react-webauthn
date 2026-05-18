// ----------------------------------------------------------------------------
// Tiny JSON fetch wrapper used by all client → server calls.
//
// The critical detail is `credentials: 'include'`: every request carries the
// session cookie. Without it the server can't correlate the /verify request
// with the challenge it stashed on /options, and every ceremony fails.
// ----------------------------------------------------------------------------

/**
 * Send a JSON request, parse the JSON response, throw on non-2xx.
 * Used as the implementation behind api.get / api.post / api.del below.
 */
async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    credentials: 'include', // send session cookie — required for WebAuthn flows
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data as T;
}

/** Verb-flavored helpers so call sites read naturally. */
export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body),
  del:  <T>(path: string) => request<T>('DELETE', path),
};

/** Shape of GET /api/me — the logged-in user + their registered passkeys. */
export type Me = {
  username: string;
  credentials: { id: string; label: string; createdAt: string; transports?: string[] }[];
};
