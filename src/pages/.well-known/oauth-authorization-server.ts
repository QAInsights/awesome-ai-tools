/**
 * RFC 8414 OAuth 2.0 Authorization Server Metadata
 * Served at /.well-known/oauth-authorization-server
 */
import type { APIRoute } from 'astro';
import { buildAuthorizationServerMetadata } from '../../lib/oauth-metadata';
import { jsonError } from '../../lib/server/request-security';

export const prerender = false;

const HEADERS = {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'public, max-age=3600',
};

export const GET: APIRoute = () => new Response(
    JSON.stringify(buildAuthorizationServerMetadata(), null, 2),
    { status: 200, headers: HEADERS },
);

export const HEAD: APIRoute = GET;

export const ALL: APIRoute = ({ request }) => jsonError(
    `Method ${request.method} not allowed for /.well-known/oauth-authorization-server`,
    405,
    {
        code: 'method_not_allowed',
        hint: 'Use GET or HEAD to retrieve RFC 8414 OAuth 2.0 Authorization Server Metadata.',
        headers: {
            'Access-Control-Allow-Origin': '*',
            Allow: 'GET, HEAD',
        },
    },
);
