import { describe, expect, test } from 'bun:test';
import {
    ALL as AUTHORIZE_ALL,
    GET as AUTHORIZE_GET,
} from '../../../../src/pages/api/auth/oauth/authorize';
import {
    ALL as TOKEN_ALL,
    POST as TOKEN_POST,
} from '../../../../src/pages/api/auth/oauth/token';

describe('/api/auth/oauth/authorize', () => {
    test('rejects missing response_type with RFC 6749 invalid_request', async () => {
        const url = new URL('https://ai.dosa.dev/api/auth/oauth/authorize');
        const res = await AUTHORIZE_GET({ url } as Parameters<typeof AUTHORIZE_GET>[0]);
        expect(res.status).toBe(400);
        expect(res.headers.get('Cache-Control')).toBe('no-store');
        expect(await res.json()).toMatchObject({ error: 'invalid_request', code: 'invalid_request' });
    });

    test('rejects unsupported response_type and unknown scopes', async () => {
        const badType = await AUTHORIZE_GET({
            url: new URL('https://ai.dosa.dev/api/auth/oauth/authorize?response_type=token'),
        } as Parameters<typeof AUTHORIZE_GET>[0]);
        expect(badType.status).toBe(400);
        expect(await badType.json()).toMatchObject({ error: 'unsupported_response_type' });

        const badScope = await AUTHORIZE_GET({
            url: new URL('https://ai.dosa.dev/api/auth/oauth/authorize?response_type=code&client_id=test&redirect_uri=https://example.com/cb&code_challenge=abc&code_challenge_method=S256&scope=admin:all'),
        } as Parameters<typeof AUTHORIZE_GET>[0]);
        expect(badScope.status).toBe(400);
        expect(await badScope.json()).toMatchObject({ error: 'invalid_scope' });
    });

    test('returns unauthorized_client for unregistered clients with valid PKCE params', async () => {
        const url = new URL('https://ai.dosa.dev/api/auth/oauth/authorize?response_type=code&client_id=demo&redirect_uri=https://example.com/cb&code_challenge=abc123&code_challenge_method=S256&scope=catalog:read');
        const res = await AUTHORIZE_GET({ url } as Parameters<typeof AUTHORIZE_GET>[0]);
        expect(res.status).toBe(400);
        expect(await res.json()).toMatchObject({ error: 'unauthorized_client' });
    });

    test('returns 405 JSON for POST', async () => {
        const res = await AUTHORIZE_ALL({
            request: new Request('https://ai.dosa.dev/api/auth/oauth/authorize', { method: 'POST' }),
        } as Parameters<typeof AUTHORIZE_ALL>[0]);
        expect(res.status).toBe(405);
        expect(res.headers.get('Allow')).toBe('GET, HEAD');
    });
});

describe('/api/auth/oauth/token', () => {
    test('rejects unsupported grant_type and invalid grants with no-store headers', async () => {
        const badGrant = await TOKEN_POST({
            request: new Request('https://ai.dosa.dev/api/auth/oauth/token', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: 'grant_type=client_credentials',
            }),
        } as Parameters<typeof TOKEN_POST>[0]);
        expect(badGrant.status).toBe(400);
        expect(badGrant.headers.get('Cache-Control')).toBe('no-store');
        expect(badGrant.headers.get('Pragma')).toBe('no-cache');
        expect(await badGrant.json()).toMatchObject({ error: 'unsupported_grant_type' });

        const invalidGrant = await TOKEN_POST({
            request: new Request('https://ai.dosa.dev/api/auth/oauth/token', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    grant_type: 'authorization_code',
                    code: 'expired-code',
                    code_verifier: 'verifier',
                    client_id: 'demo',
                    redirect_uri: 'https://example.com/cb',
                }),
            }),
        } as Parameters<typeof TOKEN_POST>[0]);
        expect(invalidGrant.status).toBe(400);
        expect(await invalidGrant.json()).toMatchObject({ error: 'invalid_grant' });
    });

    test('returns 405 JSON for GET', async () => {
        const res = await TOKEN_ALL({
            request: new Request('https://ai.dosa.dev/api/auth/oauth/token', { method: 'GET' }),
        } as Parameters<typeof TOKEN_ALL>[0]);
        expect(res.status).toBe(405);
        expect(res.headers.get('Allow')).toBe('POST');
    });
});
