export const ACCESS_TOKEN_STORAGE_KEY = 'padmavati_retailer_access_token';

interface DecodedJwtExp {
  exp?: unknown;
}

function isBrowser(): boolean {
  return typeof window !== 'undefined';
}

/**
 * Decodes only the `exp` claim from a JWT payload for client-side UX expiry checks.
 * This does NOT verify the signature and MUST NOT be treated as a security control.
 */
function getTokenExpirationMs(token: string): number | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) {
      return null;
    }

    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const jsonPayload = atob(padded);
    const parsed = JSON.parse(jsonPayload) as DecodedJwtExp;

    if (typeof parsed.exp !== 'number' || !Number.isFinite(parsed.exp)) {
      return null;
    }

    return parsed.exp * 1000;
  } catch {
    return null;
  }
}

export function isTokenExpired(token: string): boolean {
  const expirationMs = getTokenExpirationMs(token);
  if (expirationMs === null) {
    // If no numeric `exp` claim can be read, treat malformed tokens as unusable
    // only when they do not have 3 JWT segments; otherwise let the backend validate.
    return token.split('.').length !== 3;
  }
  return Date.now() >= expirationMs;
}

export function getAccessToken(): string | null {
  if (!isBrowser()) {
    return null;
  }

  try {
    const token = window.localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY);
    if (!token) {
      return null;
    }
    if (isTokenExpired(token)) {
      window.localStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
      return null;
    }
    return token;
  } catch {
    return null;
  }
}

export function setAccessToken(token: string): void {
  if (!isBrowser()) {
    return;
  }

  try {
    window.localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, token);
  } catch {
    // Storage may be disabled or full in restricted browser contexts.
  }
}

export function clearAccessToken(): void {
  if (!isBrowser()) {
    return;
  }

  try {
    window.localStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage access errors during sign-out cleanup.
  }
}

export function hasActiveSession(): boolean {
  return getAccessToken() !== null;
}
