const CSRF_COOKIE_NAME = 'pf_csrf';

let inMemoryCsrfToken: string | null = null;
let installed = false;

export function setCsrfToken(token: string | null | undefined) {
  inMemoryCsrfToken = token ? String(token).trim() : null;
}

export function getCsrfTokenFromCookie(): string | null {
  if (typeof document === 'undefined') return inMemoryCsrfToken;
  const cookies = document.cookie ? document.cookie.split(';') : [];
  for (const part of cookies) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    if (key === CSRF_COOKIE_NAME) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return part.slice(idx + 1).trim();
      }
    }
  }
  return inMemoryCsrfToken;
}

export function getCsrfToken(): string | null {
  return getCsrfTokenFromCookie() || inMemoryCsrfToken;
}

function resolveRequestPath(input: RequestInfo | URL): { sameOrigin: boolean; pathname: string } {
  if (typeof window === 'undefined') {
    return { sameOrigin: false, pathname: '' };
  }
  try {
    const rawUrl =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    const parsed = new URL(rawUrl, window.location.origin);
    return {
      sameOrigin: parsed.origin === window.location.origin,
      pathname: parsed.pathname,
    };
  } catch {
    return { sameOrigin: false, pathname: '' };
  }
}

/**
 * Installs a lightweight global fetch interceptor so every same-origin `/api/*` request
 * automatically carries `credentials: 'same-origin'`, attaches `X-CSRF-Token` on mutating
 * requests, and triggers `pf:auth-required` when a session expires (HTTP 401).
 */
export function installCsrfFetchInterceptor() {
  if (installed || typeof window === 'undefined' || typeof window.fetch !== 'function') return;
  installed = true;

  const originalFetch = window.fetch.bind(window);

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const { sameOrigin, pathname } = resolveRequestPath(input);
    const isApiCall = sameOrigin && pathname.toLowerCase().startsWith('/api/');

    if (!isApiCall) {
      return originalFetch(input, init);
    }

    const method = (
      init?.method ||
      (typeof input !== 'string' && !(input instanceof URL) ? input.method : 'GET') ||
      'GET'
    ).toUpperCase();

    const isMutating = !['GET', 'HEAD', 'OPTIONS'].includes(method);
    const nextInit: RequestInit = {
      ...init,
      credentials: init?.credentials ?? 'same-origin',
    };

    if (isMutating) {
      const headers = new Headers(
        init?.headers ?? (typeof input !== 'string' && !(input instanceof URL) ? input.headers : undefined)
      );
      const token = getCsrfToken();
      if (token && !headers.has('X-CSRF-Token')) {
        headers.set('X-CSRF-Token', token);
      }
      nextInit.headers = headers;
    }

    const response = await originalFetch(input, nextInit);

    const lowerPath = pathname.toLowerCase();
    if (response.status === 401 && !lowerPath.startsWith('/api/auth/')) {
      window.dispatchEvent(new CustomEvent('pf:auth-required'));
    }

    return response;
  };
}
