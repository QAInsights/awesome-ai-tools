import { afterEach, describe, expect, test } from 'bun:test';
import { GET } from './[slug]';

const originalFetch = globalThis.fetch;

const GOOGLE_MISSING_ICON_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAACXBIWXMAAAsSAAALEgHS3X78AAACiElEQVQ4EaVTzU8TURCf2tJuS7tQtlRb6UKBIkQwkRRSEzkQgyEc6lkOKgcOph78Y+CgjXjDs2i44FXY9AMTlQRUELZapVlouy3d7kKtb0Zr0MSLTvL2zb75eL838xtTvV6H/xELBptMJojeXLCXyobnyog4YhzXYvmCFi6qVSfaeRdXdrfaU1areV5KykmX06rcvzumjY/1ggkR3Jh+bNf1mr8v1D5bLuvR3qDgFbvbBJYIrE1mCIoCrKxsHuzK+Rzvsi29+6DEbTZz9unijEYI8ObBgXOzlcrx9OAlXyDYKUCzwwrDQx1wVDGg089Dt+gR3mxmhcUnaWeoxwMbm/vzDFzmDEKMMNhquRqduT1KwXiGt0vre6iSeAUHNDE0d26NBtAXY9BACQyjFusKuL2Ry+IPb/Y9ZglwuVscdHaknUChqLF/O4jn3V5dP4mhgRJgwSYm+gV0Oi3XrvYB30yvhGa7BS70eGFHPoTJyQHhMK+F0ZesRVVznvXw5Ixv7/C10moEo6OZXbWvlFAF9FVZDOqEABUMRIkMd8GnLwVWg9/RkJF9sA4oDfYQAuzzjqzwvnaRUFxn/X2ZlmGLXAE7AL52B4xHgqAUqrC1nSNuoJkQtLkdqReszz/9aRvq90NOKdOS1nch8TpL555WDp49f3uAMXhACRjD5j4ykuCtf5PP7Fm1b0DIsl/VHGezzP1KwOiZQobFF9YyjSRYQETRENSlVzI8iK9mWlzckpSSCQHVALmN9Az1euDho9Xo8vKGd2rqooA8yBcrwHgCqYR0kMkWci08t/R+W4ljDCanWTg9TJGwGNaNk3vYZ7VUdeKsYJGFNkfSzjXNrSX20s4/h6kB81/271ghG17l+rPTAAAAAElFTkSuQmCC';

function googleMissingIconBytes(): Uint8Array {
    return Uint8Array.from(atob(GOOGLE_MISSING_ICON_BASE64), char => char.charCodeAt(0));
}

afterEach(() => {
    globalThis.fetch = originalFetch;
});

function requestIcon(slug: string) {
    return GET({ params: { slug } } as unknown as Parameters<typeof GET>[0]);
}

describe('tool icon route', () => {
    test('returns 404 for an unknown slug without fetching', async () => {
        let fetchCalled = false;
        globalThis.fetch = (async () => {
            fetchCalled = true;
            return new Response('icon');
        }) as unknown as typeof fetch;

        const response = await requestIcon('not-a-catalog-tool');

        expect(response.status).toBe(404);
        expect(response.headers.get('content-type')).toStartWith('text/plain');
        expect(response.headers.get('cache-control')).toBe('public, max-age=3600');
        expect(fetchCalled).toBe(false);
    });

    test('returns an image and shared cache headers for a known tool', async () => {
        let requestedUrl = '';
        let redirectMode: RequestRedirect | undefined;
        globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
            requestedUrl = String(input);
            redirectMode = init?.redirect;
            return new Response('icon bytes', {
                headers: { 'Content-Type': 'image/png' },
            });
        }) as unknown as typeof fetch;

        const response = await requestIcon('grok-build');

        expect(response.status).toBe(200);
        expect(response.headers.get('content-type')).toBe('image/png');
        expect(response.headers.get('cache-control')).toBe('public, max-age=86400, s-maxage=604800');
        expect(await response.text()).toBe('icon bytes');
        expect(requestedUrl).toBe('https://www.google.com/s2/favicons?domain=x.ai&sz=128');
        expect(redirectMode).toBe('follow');
    });

    test('returns 404 for the Google missing-favicon placeholder', async () => {
        globalThis.fetch = (async () => new Response(googleMissingIconBytes().buffer as ArrayBuffer, {
            headers: { 'Content-Type': 'image/png' },
        })) as unknown as typeof fetch;

        const response = await requestIcon('grok-build');

        expect(response.status).toBe(404);
        expect(response.headers.get('cache-control')).toBe('public, max-age=3600');
    });

    test('returns 404 when the upstream response is not an image', async () => {
        globalThis.fetch = (async () => new Response('<html></html>', {
            headers: { 'Content-Type': 'text/html' },
        })) as unknown as typeof fetch;

        const response = await requestIcon('grok-build');

        expect(response.status).toBe(404);
        expect(response.headers.get('cache-control')).toBe('public, max-age=3600');
    });

    test('returns 404 when the upstream response is not ok', async () => {
        globalThis.fetch = (async () => new Response('unavailable', {
            status: 502,
            headers: { 'Content-Type': 'image/png' },
        })) as unknown as typeof fetch;

        const response = await requestIcon('grok-build');

        expect(response.status).toBe(404);
        expect(response.headers.get('cache-control')).toBe('no-store');
    });

    test('returns 404 when the upstream fetch throws', async () => {
        globalThis.fetch = (async () => {
            throw new Error('network failure');
        }) as unknown as typeof fetch;

        const response = await requestIcon('grok-build');

        expect(response.status).toBe(404);
        expect(response.headers.get('cache-control')).toBe('no-store');
    });
});
