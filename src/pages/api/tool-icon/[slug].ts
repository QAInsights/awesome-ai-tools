import type { APIRoute } from 'astro';
import { toolIconUpstreamUrl } from '../../../lib/tool-icon';
import { getToolBySlug } from '../../../lib/tools';

export const prerender = false;

// Google's favicon service can return its generic globe image when a site has no icon.
const GOOGLE_MISSING_ICON_SHA256 = '59bfe9bc385ad69f50793ce4a53397316d7a875a7148a63c16df9b674c6cda64';

async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

function notFound(cacheControl = 'public, max-age=3600'): Response {
    return new Response('Tool icon not found', {
        status: 404,
        headers: {
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': cacheControl,
        },
    });
}

export const GET: APIRoute = async ({ params }) => {
    const tool = getToolBySlug(params.slug ?? '');
    if (!tool) return notFound();

    const upstreamUrl = toolIconUpstreamUrl(tool.url);
    if (!upstreamUrl) return notFound();

    let upstream: Response;
    try {
        upstream = await fetch(upstreamUrl, { redirect: 'follow' });
    } catch {
        return notFound('no-store');
    }

    const contentType = upstream.headers.get('content-type') ?? '';
    if (!upstream.ok) return notFound('no-store');
    if (!contentType.toLowerCase().startsWith('image/')) return notFound();

    const bytes = await upstream.arrayBuffer();
    if (await sha256Hex(bytes) === GOOGLE_MISSING_ICON_SHA256) return notFound();

    return new Response(bytes, {
        headers: {
            'Content-Type': contentType,
            'Cache-Control': 'public, max-age=86400, s-maxage=604800',
        },
    });
};
