import { jsonError } from './request-security';

const SITE = 'https://ai.dosa.dev';

export const AGENT_LINK_HEADER = [
    '</developers>; rel="help"; type="text/html"',
    '</api/v1/openapi.json>; rel="service-desc"; type="application/openapi+json"',
    '</llms.txt>; rel="describedby"; type="text/markdown"',
    '</.well-known/oauth-protected-resource>; rel="oauth-protected-resource"; type="application/json"',
    '</.well-known/oauth-authorization-server>; rel="oauth-authorization-server"; type="application/json"',
].join(', ');

const MARKDOWN_MIRROR_PATTERNS = [
    /^\/developers$/,
    /^\/tools\/[^/]+$/,
    /^\/category\/[^/]+$/,
    /^\/compare\/[^/]+$/,
    /^\/switch\/[^/]+$/,
    /^\/best\/[^/]+$/,
    /^\/blog\/[^/]+$/,
    /^\/ship-100\/(?:10|50)$/,
];

function parseQuality(params: string[]): number {
    for (const param of params) {
        const [key, value] = param.split('=').map(part => part.trim().toLowerCase());
        if (key === 'q' && value !== undefined) {
            const parsed = Number.parseFloat(value);
            return Number.isFinite(parsed) ? Math.max(0, Math.min(1, parsed)) : 0;
        }
    }
    return 1;
}

/**
 * RFC 9110 Accept header preference check for text/markdown.
 * Returns true only when text/markdown is explicitly requested (not via wildcard)
 * with q > 0 and q >= the effective quality of text/html (considering exact
 * text/html / application/xhtml+xml, text/*, and *\/* ranges by specificity).
 */
export function wantsMarkdown(acceptHeader: string | null): boolean {
    if (!acceptHeader) return false;

    let markdownQ = -1;
    let exactHtmlQ = -1;
    let textWildcardQ = -1;
    let anyWildcardQ = -1;

    for (const rawRange of acceptHeader.split(',')) {
        const parts = rawRange.trim().split(';').map(part => part.trim()).filter(Boolean);
        if (parts.length === 0) continue;
        const mediaType = parts[0]!.toLowerCase();
        const q = parseQuality(parts.slice(1));

        if (mediaType === 'text/markdown') {
            markdownQ = Math.max(markdownQ, q);
        } else if (mediaType === 'text/html' || mediaType === 'application/xhtml+xml') {
            exactHtmlQ = Math.max(exactHtmlQ, q);
        } else if (mediaType === 'text/*') {
            textWildcardQ = Math.max(textWildcardQ, q);
        } else if (mediaType === '*/*') {
            anyWildcardQ = Math.max(anyWildcardQ, q);
        }
    }

    if (markdownQ <= 0) return false;
    const htmlQ = exactHtmlQ >= 0
        ? exactHtmlQ
        : textWildcardQ >= 0
            ? textWildcardQ
            : anyWildcardQ;
    return htmlQ < 0 || markdownQ >= htmlQ;
}

export function appendVaryHeader(headers: Headers, token: string): void {
    const existing = headers.get('Vary');
    if (!existing) {
        headers.set('Vary', token);
        return;
    }
    const tokens = existing.split(',').map(part => part.trim()).filter(Boolean);
    if (!tokens.some(part => part.toLowerCase() === token.toLowerCase())) {
        headers.set('Vary', [...tokens, token].join(', '));
    }
}

export function resolveMarkdownAssetPath(pathname: string): string | null {
    const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
    if (normalized === '/' || normalized === '/index.html' || normalized === '/zh') {
        return '/llms.txt';
    }
    if (normalized.endsWith('.md') || normalized.endsWith('.xml') || normalized.endsWith('.json')) {
        return null;
    }
    if (MARKDOWN_MIRROR_PATTERNS.some(pattern => pattern.test(normalized))) {
        return `${normalized}.md`;
    }
    return null;
}

export function buildMarkdownNotFoundResponse(pathname: string, method = 'GET'): Response {
    const safePath = pathname.replace(/[`\r\n]/g, '').slice(0, 200) || '/';
    const body = [
        '# 404 Not Found',
        '',
        `The requested path \`${safePath}\` does not exist on **AI Dosa** (${SITE}).`,
        '',
        '## Where to go next',
        '',
        `- [API & Developer Portal](${SITE}/developers) — REST API documentation, quickstart, and interactive sandbox`,
        `- [LLM Site Overview (llms.txt)](${SITE}/llms.txt) — curated summary of all categories, pages, and APIs`,
        `- [Full Tool Listing (llms-full.txt)](${SITE}/llms-full.txt) — every AI coding tool with URL and description`,
        `- [Sitemap](${SITE}/sitemap-index.xml) — complete XML sitemap of indexable pages`,
        `- [OpenAPI 3.1 Specification](${SITE}/api/v1/openapi.json) — machine-readable API contract`,
        `- [OAuth Protected Resource Metadata](${SITE}/.well-known/oauth-protected-resource) — declared API scopes (RFC 9728)`,
        `- [Directory Homepage](${SITE}/) — browse the curated AI coding tools directory`,
        '',
    ].join('\n');

    return new Response(method.toUpperCase() === 'HEAD' ? null : body, {
        status: 404,
        headers: {
            'Content-Type': 'text/markdown; charset=utf-8',
            'Vary': 'Accept',
            'Cache-Control': 'no-store',
            'Link': AGENT_LINK_HEADER,
        },
    });
}

function isJsonResponse(response: Response): boolean {
    const contentType = response.headers.get('Content-Type') ?? '';
    return contentType.toLowerCase().includes('application/json')
        || contentType.toLowerCase().includes('+json');
}

function isApiPath(pathname: string): boolean {
    return pathname === '/api' || pathname.startsWith('/api/') || pathname.startsWith('/.well-known/');
}

function withResponseHeaders(
    response: Response,
    mutate: (headers: Headers) => void,
): Response {
    const headers = new Headers(response.headers);
    mutate(headers);
    return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
    });
}

export type AstroFetch = (request: Request, env: Env, ctx: ExecutionContext) => Promise<Response> | Response;

export async function handleAgenticFetch(
    request: Request,
    env: Env,
    ctx: ExecutionContext,
    astroFetch: AstroFetch,
): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;
    const method = request.method.toUpperCase();
    const accept = request.headers.get('Accept');
    const markdownRequested = wantsMarkdown(accept);
    const markdownAssetPath = (method === 'GET' || method === 'HEAD')
        ? resolveMarkdownAssetPath(pathname)
        : null;

    if (markdownRequested && markdownAssetPath && env?.ASSETS) {
        const assetUrl = new URL(markdownAssetPath, url.origin);
        const assetResponse = await env.ASSETS.fetch(new Request(assetUrl.toString(), { method: 'GET' }));
        if (assetResponse.ok) {
            const body = method === 'HEAD' ? null : await assetResponse.text();
            return new Response(body, {
                status: 200,
                headers: {
                    'Content-Type': 'text/markdown; charset=utf-8',
                    'Vary': 'Accept',
                    'Cache-Control': 'public, max-age=300, s-maxage=3600',
                    'Link': AGENT_LINK_HEADER,
                },
            });
        }
    }

    const response = await astroFetch(request, env, ctx);

    if (response.status >= 400 && isApiPath(pathname) && !isJsonResponse(response)) {
        if (response.status === 404) {
            return jsonError(`API endpoint not found: ${pathname}`, 404, {
                code: 'endpoint_not_found',
                hint: 'Inspect available API endpoints and query parameters at https://ai.dosa.dev/api/v1/openapi.json.',
                headers: {
                    'Access-Control-Allow-Origin': '*',
                    'Link': AGENT_LINK_HEADER,
                },
            });
        }
        if (response.status === 405) {
            return jsonError(`Method ${method} not allowed for ${pathname}`, 405, {
                code: 'method_not_allowed',
                hint: 'Check the allowed HTTP methods for this endpoint at https://ai.dosa.dev/api/v1/openapi.json.',
                headers: {
                    'Access-Control-Allow-Origin': '*',
                    'Link': AGENT_LINK_HEADER,
                },
            });
        }
        const rawText = (await response.text()).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        const message = rawText.slice(0, 200) || `Request failed with status ${response.status}`;
        return jsonError(message, response.status, {
            headers: {
                'Access-Control-Allow-Origin': '*',
                'Link': AGENT_LINK_HEADER,
            },
        });
    }

    if (response.status === 404 && !isApiPath(pathname)) {
        if (markdownRequested) {
            return buildMarkdownNotFoundResponse(pathname, method);
        }
        return withResponseHeaders(response, headers => {
            appendVaryHeader(headers, 'Accept');
        });
    }

    if (markdownAssetPath !== null) {
        return withResponseHeaders(response, headers => {
            appendVaryHeader(headers, 'Accept');
            if ((pathname === '/' || pathname === '/zh') && !headers.has('Link')) {
                headers.set('Link', AGENT_LINK_HEADER);
            }
        });
    }

    return response;
}
