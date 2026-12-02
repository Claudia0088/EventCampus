/* Shared API origin, credentials and CSRF handling for browser requests. */
(() => {
    const API_BASE = `${window.location.protocol === 'https:'
        ? window.location.origin
        : `http://${window.location.hostname}:8080`}/api`;
    const nativeFetch = window.fetch.bind(window);
    const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS', 'TRACE']);

    function readXsrfCookie() {
        const cookie = document.cookie.split('; ')
            .find(value => value.startsWith('XSRF-TOKEN='));
        return cookie ? decodeURIComponent(cookie.slice('XSRF-TOKEN='.length)) : '';
    }

    async function getXsrfToken(origin) {
        let token = readXsrfCookie();
        if (token) return token;

        const response = await nativeFetch(`${origin}/api/auth/csrf`, {
            credentials: 'include',
            cache: 'no-store',
            headers: { Accept: 'application/json' }
        });
        if (!response.ok) throw new Error('Impossible de préparer la protection CSRF.');

        const data = await response.json();
        token = readXsrfCookie() || data.token || '';
        if (!token) throw new Error('Jeton CSRF absent. Rechargez la page puis réessayez.');
        return token;
    }

    async function apiFetch(path, options = {}) {
        const url = /^https?:\/\//i.test(path)
            ? new URL(path)
            : new URL(`${API_BASE}${path.startsWith('/') ? path : `/${path}`}`);
        const method = (options.method || 'GET').toUpperCase();
        const headers = new Headers({ Accept: 'application/json' });
        new Headers(options.headers || {}).forEach((value, key) => headers.set(key, value));

        const csrfExempt = url.pathname.endsWith('/api/auth/login')
            || url.pathname.endsWith('/api/auth/register');
        if (!safeMethods.has(method) && !csrfExempt) {
            headers.set('X-XSRF-TOKEN', await getXsrfToken(url.origin));
        }

        return nativeFetch(url.href, {
            ...options,
            method,
            credentials: 'include',
            headers
        });
    }

    window.EventCampusApi = { baseUrl: API_BASE, fetch: apiFetch };
})();
