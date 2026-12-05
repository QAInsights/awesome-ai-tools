import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { GET as GET_DEV_MD } from '../../src/pages/developers.md';
import { GET as GET_LLMS_TXT } from '../../src/pages/llms.txt';

describe('developer portal and agent instructions', () => {
    test('/developers page includes AI Dosa + API in title and H1, sandbox, and GitHub org link', () => {
        const source = readFileSync(new URL('../../src/pages/developers.astro', import.meta.url), 'utf8');
        expect(source).toContain('title="AI Dosa API & Developer Portal');
        expect(source).toContain('AI Dosa API &amp; Developer Portal');
        expect(source).toContain('id="apiSandboxForm"');
        expect(source).toContain('https://github.com/QAInsights');
        expect(source).toContain('/.well-known/oauth-authorization-server');
    });

    test('homepage links /developers and GitHub org directly', () => {
        const source = readFileSync(new URL('../../src/components/pages/HomePage.astro', import.meta.url), 'utf8');
        expect(source).toContain('href="/developers"');
        expect(source).toContain('https://github.com/QAInsights');
    });

    test('/developers.md returns Markdown documentation with endpoints and scopes', async () => {
        const res = await GET_DEV_MD({} as Parameters<typeof GET_DEV_MD>[0]);
        expect(res.status).toBe(200);
        expect(res.headers.get('Content-Type')).toContain('text/markdown');
        const body = await res.text();
        expect(body).toContain('# AI Dosa API & Developer Portal');
        expect(body).toContain('https://ai.dosa.dev/api/v1/tools');
        expect(body).toContain('https://ai.dosa.dev/.well-known/oauth-authorization-server');
        expect(body).toContain('catalog:read');
    });

    test('/llms.txt includes a concrete When to use AI Dosa section and developer portal links', async () => {
        const res = await GET_LLMS_TXT({} as Parameters<typeof GET_LLMS_TXT>[0]);
        expect(res.status).toBe(200);
        const body = await res.text();
        expect(body).toContain('## When to use AI Dosa');
        expect(body).toContain('**When NOT to use AI Dosa**');
        expect(body).toContain('https://ai.dosa.dev/developers');
        expect(body).toContain('https://ai.dosa.dev/.well-known/oauth-authorization-server');
        expect(body).toContain('https://github.com/QAInsights');
    });
});
