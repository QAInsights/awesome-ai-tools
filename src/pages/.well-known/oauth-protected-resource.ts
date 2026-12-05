/**
 * RFC 9728 OAuth 2.0 Protected Resource Metadata - /.well-known/oauth-protected-resource
 *
 * Declares machine-readable scopes_supported and documentation links so agents
 * can discover least-privilege permissions for ai.dosa.dev APIs.
 */
import type { APIRoute } from 'astro';
import { buildProtectedResourceMetadata } from '../../lib/oauth-metadata';
import { jsonError } from '../../lib/server/request-security';

export const prerender = false;

const HEADERS = {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'public, max-age=3600',
};

export const GET: APIRoute = () => new Response(
    JSON.stringify(buildProtectedResourceMetadata(), null, 2),
    { status: 200, headers: HEADERS },
);

export const HEAD: APIRoute = GET;

export const ALL: APIRoute = ({ request }) => jsonError(
    `Method ${request.method} not allowed for /.well-known/oauth-protected-resource`,
    405,
    {
        code: 'method_not_allowed',
        hint: 'Use GET or HEAD to retrieve RFC 9728 OAuth Protected Resource Metadata.',
        headers: {
            'Access-Control-Allow-Origin': '*',
            Allow: 'GET, HEAD',
        },
    },
);
