export const ACCESS_TOKEN_STORAGE_KEY = 'retailer_access_token';

function isBrowser(): boolean {
  return typeof window !== 'undefined';
}

/**
 * Retrieves the stored JWT access token from localStorage without treating
 * presence alone as proof of validity. Callers must validate the token
 * against the backend (`GET /users/me`).
 */
export function getAccessToken(): string | null {
  if (!isBrowser()) {
    return null;
  }

  try {
    const token = window.localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY);
    if (!token || token.trim().length === 0) {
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
