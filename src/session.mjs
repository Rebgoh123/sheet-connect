const MAX_SESSION_MS = 60 * 60 * 1000;

/**
 * Remembers a sign-in for this browser tab only, for at most an hour.
 * A session saved under another client ID or marker is refused, so changing the marker forgets it.
 */
export function sessionStore(key) {
  const valid = (value, clientId, marker) => {
    const now = Date.now();
    return value?.version === 1 && typeof clientId === 'string' && !!clientId && value.clientId === clientId && (value.forgetMarker ?? null) === (marker ?? null) &&
      typeof value.accountId === 'string' && /^[a-zA-Z0-9_-]{1,200}$/.test(value.accountId) &&
      typeof value.token === 'string' && /^[a-zA-Z0-9._~+/-]{1,8192}={0,2}$/.test(value.token) &&
      Number.isFinite(value.expiresAt) && value.expiresAt > now && value.expiresAt <= now + MAX_SESSION_MS;
  };
  const clear = storage => { try { (storage ?? globalThis.sessionStorage).removeItem(key); return true; } catch { return false; } };
  return {
    load(clientId, { marker, storage } = {}) {
      try {
        const raw = (storage ?? globalThis.sessionStorage).getItem(key);
        if (!raw) return null;
        const value = raw.length <= 12000 ? JSON.parse(raw) : null;
        if (valid(value, clientId, marker)) return { token: value.token, expiresAt: value.expiresAt, accountId: value.accountId };
      } catch { /* Fall through and remove it. */ }
      clear(storage);
      return null;
    },
    save({ token, expiresAt, accountId }, clientId, { marker, storage } = {}) {
      try {
        const value = { version: 1, clientId, forgetMarker: marker ?? null, accountId, token, expiresAt: Math.min(expiresAt, Date.now() + MAX_SESSION_MS) };
        if (!valid(value, clientId, marker)) return false;
        (storage ?? globalThis.sessionStorage).setItem(key, JSON.stringify(value));
        return true;
      } catch { return false; }
    },
    clear,
  };
}
