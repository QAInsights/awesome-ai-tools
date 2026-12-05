/**
 * OAuth 2.0 Authorization Endpoint (/api/auth/oauth/authorize)
 *
 * Advertised by /.well-known/oauth-authorization-server (RFC 8414).
 * Validates RFC 6749 + PKCE (RFC 7636) authorization parameters and returns
 * structured RFC 6749 JSON errors. Public catalog endpoints (/api/v1/tools)
 * require no OAuth authorization.
 */
import type { APIRoute } from 'astro';
import { API_SCOPES, SITE_ORIGIN } from '../../../../lib/oauth-metadata';
import { jsonError } from '../../../../lib/server/request-security';

export const prerender = false;

const NO_STORE = {
    'Cache-Control': 'no-store',
    Pragma: 'no-cache',
    'Content-Type': 'application/json; charset=utf-8',
};

function oauthError(error: string, description: string, hint: string, status = 400): Response {
    return new Response(JSON.stringify({
        error,
        error_description: description,
        code: error,
        message: description,
        hint,
        docs: `${SITE_ORIGIN}/developers#authentication`,
    }), { status, headers: NO_STORE });
}

function isValidRedirectUri(raw: string): boolean {
    try {
        const parsed = new URL(raw);
        if (parsed.hash) return false;
        return parsed.protocol === 'https:'
            || (parsed.protocol === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'));
    } catch {
        return false;
    }
}

export const GET: APIRoute = ({ url }) => {
    const responseType = url.searchParams.get('response_type')?.trim();
    const clientId = url.searchParams.get('client_id')?.trim();
    const redirectUri = url.searchParams.get('redirect_uri')?.trim();
    const codeChallenge = url.searchParams.get('code_challenge')?.trim();
    const codeChallengeMethod = url.searchParams.get('code_challenge_method')?.trim();
    const scope = url.searchParams.get('scope')?.trim();

    if (!responseType) {
        return oauthError(
            'invalid_request',
            'Missing required parameter: response_type.',
            'Pass response_type=code with PKCE (code_challenge and code_challenge_method=S256). Public catalog queries at /api/v1/tools require no OAuth flow.',
        );
    }
    if (responseType !== 'code') {
        return oauthError(
            'unsupported_response_type',
            `Unsupported response_type: ${responseType}.`,
            'Only response_type=code is supported per /.well-known/oauth-authorization-server.',
        );
    }
    if (!clientId) {
        return oauthError(
            'invalid_request',
            'Missing required parameter: client_id.',
            'Provide a registered client_id, or use the public catalog API at /api/v1/tools without authentication.',
        );
    }
    if (!redirectUri || !isValidRedirectUri(redirectUri)) {
        return oauthError(
            'invalid_request',
            'Missing or invalid redirect_uri (must be HTTPS or loopback without fragment).',
            'Provide an exact HTTPS (or localhost) redirect_uri.',
        );
    }
    if (!codeChallenge || codeChallengeMethod !== 'S256') {
        return oauthError(
            'invalid_request',
            'PKCE S256 is required (code_challenge and code_challenge_method=S256).',
            'Generate an S256 PKCE code_challenge per RFC 7636.',
        );
    }
    if (scope) {
        const unknown = scope.split(/\s+/).filter(s => s && !(s in API_SCOPES));
        if (unknown.length > 0) {
            return oauthError(
                'invalid_scope',
                `Unknown OAuth scope(s): ${unknown.join(', ')}.`,
                `Allowed scopes are published at ${SITE_ORIGIN}/.well-known/oauth-protected-resource.`,
            );
        }
    }

    return oauthError(
        'unauthorized_client',
        `Unknown OAuth client_id: ${clientId}. Third-party OAuth client registration is not yet open.`,
        `Use public catalog endpoints (${SITE_ORIGIN}/api/v1/tools) without auth, or sign in via the web app. See ${SITE_ORIGIN}/developers.`,
        400,
    );
};

export const HEAD: APIRoute = GET;

export const ALL: APIRoute = ({ request }) => jsonError(
    `Method ${request.method} not allowed for /api/auth/oauth/authorize`,
    405,
    {
        code: 'method_not_allowed',
        hint: 'Use GET with RFC 6749 + PKCE query parameters. See https://ai.dosa.dev/developers.',
        headers: { Allow: 'GET, HEAD' },
    },
);
