import { describe, expect, test } from 'bun:test';
import { isAllowedMutationRequest, isSameOriginRequest, jsonError } from './request-security';

describe('request origin validation', () => {
    test('accepts an exact same-origin mutation', () => {
        const request = new Request('https://ai.dosa.dev/api/favorites/cursor', {
            method: 'PUT',
            headers: { Origin: 'https://ai.dosa.dev' },
        });

        expect(isSameOriginRequest(request)).toBe(true);
    });

    test('rejects missing and cross-origin origins', () => {
        expect(isSameOriginRequest(new Request('https://ai.dosa.dev/api/favorites/cursor'))).toBe(false);
        expect(isSameOriginRequest(new Request('https://ai.dosa.dev/api/favorites/cursor', {
            headers: { Origin: 'https://attacker.example' },
        }))).toBe(false);
    });

    test('accepts a loopback preview proxy only in development', () => {
        const request = new Request('http://localhost:4321/api/favorites/cursor', {
            method: 'PUT',
            headers: { Origin: 'http://127.0.0.1:33781' },
        });

        expect(isAllowedMutationRequest(request, true)).toBe(true);
        expect(isAllowedMutationRequest(request, false)).toBe(false);
        expect(isAllowedMutationRequest(new Request('http://localhost:4321/api/favorites/cursor', {
            method: 'PUT',
            headers: { Origin: 'https://attacker.example' },
        }), true)).toBe(false);
    });
});

describe('jsonError', () => {
    test('returns structured JSON with code, message, hint, and docs', async () => {
        const res = jsonError('Unauthorized', 401);
        expect(res.status).toBe(401);
        expect(res.headers.get('Content-Type')).toContain('application/json');
        expect(res.headers.get('Cache-Control')).toBe('no-store');
        const body = await res.json();
        expect(body).toMatchObject({
            error: 'Unauthorized',
            code: 'unauthorized',
            message: 'Unauthorized',
            docs: 'https://ai.dosa.dev/api/v1/openapi.json',
        });
        expect(typeof body.hint).toBe('string');
        expect(body.hint.length).toBeGreaterThan(10);
    });

    test('supports custom code, hint, and headers', async () => {
        const res = jsonError('Tool not found', 404, {
            code: 'tool_not_found',
            hint: 'Use GET /api/v1/tools to list valid slugs.',
            headers: { 'Cache-Control': 'public, max-age=60' },
        });
        expect(res.headers.get('Cache-Control')).toBe('public, max-age=60');
        expect(await res.json()).toMatchObject({
            error: 'Tool not found',
            code: 'tool_not_found',
            hint: 'Use GET /api/v1/tools to list valid slugs.',
        });
    });
});
