import { describe, expect, test } from 'bun:test';
import { ALL, GET } from '../../../../src/pages/api/v1/tools';

describe('/api/v1/tools', () => {
    test('returns structured 404 JSON error for an unknown slug', async () => {
        const url = new URL('https://ai.dosa.dev/api/v1/tools?slug=definitely-not-a-tool-slug');
        const res = await GET({ url } as Parameters<typeof GET>[0]);
        expect(res.status).toBe(404);
        expect(res.headers.get('Content-Type')).toContain('application/json');
        const body = await res.json();
        expect(body).toMatchObject({
            error: 'Tool not found: definitely-not-a-tool-slug',
            code: 'tool_not_found',
            message: 'Tool not found: definitely-not-a-tool-slug',
            docs: 'https://ai.dosa.dev/api/v1/openapi.json',
        });
        expect(typeof body.hint).toBe('string');
    });

    test('returns structured 405 JSON error for unsupported HTTP methods', async () => {
        const request = new Request('https://ai.dosa.dev/api/v1/tools', { method: 'POST' });
        const res = await ALL({ request } as Parameters<typeof ALL>[0]);
        expect(res.status).toBe(405);
        expect(res.headers.get('Allow')).toBe('GET, OPTIONS');
        expect(res.headers.get('Content-Type')).toContain('application/json');
        const body = await res.json();
        expect(body.code).toBe('method_not_allowed');
        expect(typeof body.hint).toBe('string');
    });
});
