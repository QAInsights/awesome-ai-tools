import { describe, expect, test } from 'bun:test';
import {
    API_SCOPES,
    buildAuthorizationServerMetadata,
    buildProtectedResourceMetadata,
} from './oauth-metadata';
import { ALL, GET, HEAD } from '../pages/.well-known/oauth-protected-resource';
import {
    ALL as AUTHZ_ALL,
    GET as AUTHZ_GET,
    HEAD as AUTHZ_HEAD,
} from '../pages/.well-known/oauth-authorization-server';

describe('RFC 9728 protected resource metadata', () => {
    test('declares resource, authorization_servers, empty bearer methods, scopes_supported, and OpenAPI link', () => {
        const meta = buildProtectedResourceMetadata();
        expect(meta.resource).toBe('https://ai.dosa.dev');
        expect(meta.authorization_servers).toEqual(['https://ai.dosa.dev']);
        expect(meta.bearer_methods_supported).toEqual([]);
        expect(meta.scopes_supported).toEqual(Object.keys(API_SCOPES));
        expect(meta.scopes_supported).toContain('catalog:read');
        expect(meta.scopes_supported).toContain('stacks:write');
        expect(meta.resource_documentation).toBe('https://ai.dosa.dev/api/v1/openapi.json');
    });

    test('GET and HEAD /.well-known/oauth-protected-resource return JSON metadata', async () => {
        const res = await GET({} as Parameters<typeof GET>[0]);
        expect(res.status).toBe(200);
        expect(res.headers.get('Content-Type')).toContain('application/json');
        const body = await res.json();
        expect(body.resource).toBe('https://ai.dosa.dev');
        expect(body.authorization_servers).toEqual(['https://ai.dosa.dev']);
        expect(body.scopes_supported).toEqual(Object.keys(API_SCOPES));

        const headRes = await HEAD({} as Parameters<typeof HEAD>[0]);
        expect(headRes.status).toBe(200);
    });

    test('non-GET/HEAD methods return structured 405 JSON error', async () => {
        const res = await ALL({
            request: new Request('https://ai.dosa.dev/.well-known/oauth-protected-resource', { method: 'POST' }),
        } as Parameters<typeof ALL>[0]);
        expect(res.status).toBe(405);
        expect(res.headers.get('Allow')).toBe('GET, HEAD');
        expect(res.headers.get('Content-Type')).toContain('application/json');
        const body = await res.json();
        expect(body.code).toBe('method_not_allowed');
        expect(typeof body.hint).toBe('string');
    });
});

describe('RFC 8414 authorization server metadata', () => {
    test('declares issuer, authorization_endpoint, token_endpoint, PKCE S256, and scopes_supported', () => {
        const meta = buildAuthorizationServerMetadata();
        expect(meta).toMatchObject({
            issuer: 'https://ai.dosa.dev',
            authorization_endpoint: 'https://ai.dosa.dev/api/auth/oauth/authorize',
            token_endpoint: 'https://ai.dosa.dev/api/auth/oauth/token',
            response_types_supported: ['code'],
            grant_types_supported: ['authorization_code'],
            code_challenge_methods_supported: ['S256'],
            service_documentation: 'https://ai.dosa.dev/developers',
        });
        expect(meta.scopes_supported).toEqual(Object.keys(API_SCOPES));
    });

    test('GET and HEAD /.well-known/oauth-authorization-server return RFC 8414 JSON', async () => {
        const res = await AUTHZ_GET({} as Parameters<typeof AUTHZ_GET>[0]);
        expect(res.status).toBe(200);
        expect(res.headers.get('Content-Type')).toContain('application/json');
        const body = await res.json();
        expect(body.issuer).toBe('https://ai.dosa.dev');
        expect(body.authorization_endpoint).toBe('https://ai.dosa.dev/api/auth/oauth/authorize');
        expect(body.token_endpoint).toBe('https://ai.dosa.dev/api/auth/oauth/token');

        const headRes = await AUTHZ_HEAD({} as Parameters<typeof AUTHZ_HEAD>[0]);
        expect(headRes.status).toBe(200);
    });

    test('non-GET/HEAD methods on /.well-known/oauth-authorization-server return 405 JSON', async () => {
        const res = await AUTHZ_ALL({
            request: new Request('https://ai.dosa.dev/.well-known/oauth-authorization-server', { method: 'POST' }),
        } as Parameters<typeof AUTHZ_ALL>[0]);
        expect(res.status).toBe(405);
        expect(res.headers.get('Allow')).toBe('GET, HEAD');
        expect((await res.json()).code).toBe('method_not_allowed');
    });
});
