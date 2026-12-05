import { describe, expect, test } from 'bun:test';
import { API_SCOPES, buildProtectedResourceMetadata } from './oauth-metadata';
import { ALL, GET, HEAD } from '../pages/.well-known/oauth-protected-resource';

describe('RFC 9728 protected resource metadata', () => {
    test('declares resource, empty bearer methods, scopes_supported, and OpenAPI documentation link', () => {
        const meta = buildProtectedResourceMetadata();
        expect(meta.resource).toBe('https://ai.dosa.dev');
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
