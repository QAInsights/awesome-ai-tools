import { describe, expect, test } from 'bun:test';
import {
    AGENT_LINK_HEADER,
    appendVaryHeader,
    buildMarkdownNotFoundResponse,
    handleAgenticFetch,
    resolveMarkdownAssetPath,
    wantsMarkdown,
} from './agent-negotiation';

const fakeCtx = {} as ExecutionContext;

function makeEnv(assets: Record<string, string>) {
    return {
        ASSETS: {
            fetch: async (input: RequestInfo | URL) => {
                const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url);
                if (url.pathname in assets) {
                    return new Response(assets[url.pathname], {
                        status: 200,
                        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
                    });
                }
                return new Response('Not found', { status: 404 });
            },
        },
    } as unknown as Env;
}

describe('wantsMarkdown', () => {
    test('returns true when text/markdown is explicitly requested or preferred', () => {
        expect(wantsMarkdown('text/markdown')).toBe(true);
        expect(wantsMarkdown('text/markdown; charset=utf-8')).toBe(true);
        expect(wantsMarkdown('text/markdown, text/html;q=0.9')).toBe(true);
        expect(wantsMarkdown('text/html;q=0.8, text/markdown;q=0.9')).toBe(true);
    });

    test('returns false for HTML, wildcards, missing header, or q=0', () => {
        expect(wantsMarkdown(null)).toBe(false);
        expect(wantsMarkdown('')).toBe(false);
        expect(wantsMarkdown('*/*')).toBe(false);
        expect(wantsMarkdown('text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8')).toBe(false);
        expect(wantsMarkdown('text/html, text/markdown;q=0.5')).toBe(false);
        expect(wantsMarkdown('text/*;q=1, text/markdown;q=0.5')).toBe(false);
        expect(wantsMarkdown('*/*;q=1, text/markdown;q=0.5')).toBe(false);
        expect(wantsMarkdown('text/markdown;q=0')).toBe(false);
    });
});

describe('resolveMarkdownAssetPath', () => {
    test('maps homepage and mirror routes to markdown assets', () => {
        expect(resolveMarkdownAssetPath('/')).toBe('/llms.txt');
        expect(resolveMarkdownAssetPath('/zh')).toBe('/llms.txt');
        expect(resolveMarkdownAssetPath('/developers')).toBe('/developers.md');
        expect(resolveMarkdownAssetPath('/tools/cursor')).toBe('/tools/cursor.md');
        expect(resolveMarkdownAssetPath('/blog/cursor-deep-dive')).toBe('/blog/cursor-deep-dive.md');
        expect(resolveMarkdownAssetPath('/tools/cursor.md')).toBeNull();
        expect(resolveMarkdownAssetPath('/api/v1/tools')).toBeNull();
    });
});

describe('appendVaryHeader', () => {
    test('adds Vary token without duplicating existing tokens', () => {
        const headers = new Headers();
        appendVaryHeader(headers, 'Accept');
        expect(headers.get('Vary')).toBe('Accept');
        appendVaryHeader(headers, 'accept');
        expect(headers.get('Vary')).toBe('Accept');
        appendVaryHeader(headers, 'Accept-Encoding');
        expect(headers.get('Vary')).toBe('Accept, Accept-Encoding');
    });
});

describe('handleAgenticFetch', () => {
    const env = makeEnv({
        '/llms.txt': '# AI Dosa (ai.dosa.dev)\n\nCurated AI coding tools directory.',
        '/tools/cursor.md': '# Cursor\n\nAI-native code editor.',
    });

    test('serves Markdown with Vary: Accept on homepage when Accept: text/markdown', async () => {
        const res = await handleAgenticFetch(
            new Request('https://ai.dosa.dev/', { headers: { Accept: 'text/markdown' } }),
            env,
            fakeCtx,
            async () => new Response('<html><body>Home</body></html>', { headers: { 'Content-Type': 'text/html' } }),
        );

        expect(res.status).toBe(200);
        expect(res.headers.get('Content-Type')).toContain('text/markdown');
        expect(res.headers.get('Vary')).toContain('Accept');
        expect(res.headers.get('Link')).toBe(AGENT_LINK_HEADER);
        expect(await res.text()).toContain('# AI Dosa');
    });

    test('serves HTML with Vary: Accept on homepage when Accept: text/html', async () => {
        const res = await handleAgenticFetch(
            new Request('https://ai.dosa.dev/', { headers: { Accept: 'text/html' } }),
            env,
            fakeCtx,
            async () => new Response('<html><body>Home</body></html>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } }),
        );

        expect(res.status).toBe(200);
        expect(res.headers.get('Content-Type')).toContain('text/html');
        expect(res.headers.get('Vary')).toContain('Accept');
        expect(res.headers.get('Link')).toBe(AGENT_LINK_HEADER);
        expect(await res.text()).toContain('<html><body>Home</body></html>');
    });

    test('serves Markdown mirror for inner pages when Accept: text/markdown', async () => {
        const res = await handleAgenticFetch(
            new Request('https://ai.dosa.dev/tools/cursor', { headers: { Accept: 'text/markdown' } }),
            env,
            fakeCtx,
            async () => new Response('<html>Cursor</html>', { headers: { 'Content-Type': 'text/html' } }),
        );

        expect(res.status).toBe(200);
        expect(res.headers.get('Content-Type')).toContain('text/markdown');
        expect(res.headers.get('Vary')).toContain('Accept');
        expect(await res.text()).toContain('# Cursor');
    });

    test('returns 404 Markdown error body with helpful links when Accept: text/markdown', async () => {
        const res = await handleAgenticFetch(
            new Request('https://ai.dosa.dev/__ora-404-probe-m5f10w0r', { headers: { Accept: 'text/markdown' } }),
            env,
            fakeCtx,
            async () => new Response('<html>404</html>', { status: 404, headers: { 'Content-Type': 'text/html' } }),
        );

        expect(res.status).toBe(404);
        expect(res.headers.get('Content-Type')).toContain('text/markdown');
        expect(res.headers.get('Vary')).toContain('Accept');
        const body = await res.text();
        expect(body.length).toBeGreaterThan(20);
        expect(body).toContain('404 Not Found');
        expect(body).toContain('https://ai.dosa.dev/llms.txt');
        expect(body).toContain('https://ai.dosa.dev/sitemap-index.xml');
    });

    test('returns structured JSON 404 for unknown API paths', async () => {
        const res = await handleAgenticFetch(
            new Request('https://ai.dosa.dev/api/v1/does-not-exist'),
            env,
            fakeCtx,
            async () => new Response('<html>Not Found</html>', { status: 404, headers: { 'Content-Type': 'text/html' } }),
        );

        expect(res.status).toBe(404);
        expect(res.headers.get('Content-Type')).toContain('application/json');
        const data = await res.json();
        expect(data).toMatchObject({
            code: 'endpoint_not_found',
            docs: 'https://ai.dosa.dev/api/v1/openapi.json',
        });
        expect(typeof data.message).toBe('string');
        expect(typeof data.hint).toBe('string');
    });

    test('preserves structured JSON 404 responses on API routes even when Accept includes text/markdown', async () => {
        const res = await handleAgenticFetch(
            new Request('https://ai.dosa.dev/api/v1/tools?slug=missing', {
                headers: { Accept: 'application/json, text/markdown;q=0.5' },
            }),
            env,
            fakeCtx,
            async () => new Response(JSON.stringify({
                error: 'Tool not found: missing',
                code: 'tool_not_found',
                message: 'Tool not found: missing',
                hint: 'List available tool slugs.',
                docs: 'https://ai.dosa.dev/api/v1/openapi.json',
            }), {
                status: 404,
                headers: { 'Content-Type': 'application/json; charset=utf-8' },
            }),
        );

        expect(res.status).toBe(404);
        expect(res.headers.get('Content-Type')).toContain('application/json');
        expect(await res.json()).toMatchObject({ code: 'tool_not_found' });
    });

    test('wraps non-JSON 403/4xx API responses as structured JSON errors', async () => {
        const res = await handleAgenticFetch(
            new Request('https://ai.dosa.dev/api/v1/tools', { method: 'POST' }),
            env,
            fakeCtx,
            async () => new Response('Cross-site POST form submissions are forbidden', {
                status: 403,
                headers: { 'Content-Type': 'text/plain; charset=utf-8' },
            }),
        );

        expect(res.status).toBe(403);
        expect(res.headers.get('Content-Type')).toContain('application/json');
        const data = await res.json();
        expect(data).toMatchObject({
            error: 'Cross-site POST form submissions are forbidden',
            code: 'forbidden',
            message: 'Cross-site POST form submissions are forbidden',
            docs: 'https://ai.dosa.dev/api/v1/openapi.json',
        });
        expect(typeof data.hint).toBe('string');
    });

    test('buildMarkdownNotFoundResponse omits body on HEAD', async () => {
        const res = buildMarkdownNotFoundResponse('/missing', 'HEAD');
        expect(res.status).toBe(404);
        expect(res.headers.get('Content-Type')).toContain('text/markdown');
        expect(await res.text()).toBe('');
    });
});
