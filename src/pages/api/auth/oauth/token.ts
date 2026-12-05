/**
 * OAuth 2.0 Token Endpoint (/api/auth/oauth/token)
 *
 * Advertised by /.well-known/oauth-authorization-server (RFC 8414).
 * Validates RFC 6749 + PKCE token exchange payloads and returns RFC 6749
 * structured JSON errors with Cache-Control: no-store and Pragma: no-cache.
 */
import type { APIRoute } from 'astro';
import { SITE_ORIGIN } from '../../../../lib/oauth-metadata';
import { jsonError } from '../../../../lib/server/request-security';

export const prerender = false;

const NO_STORE = {
    'Cache-Control': 'no-store',
    Pragma: 'no-cache',
    'Content-Type': 'application/json; charset=utf-8',
};

function oauthTokenError(error: string, description: string, hint: string, status = 400): Response {
    return new Response(JSON.stringify({
        error,
        error_description: description,
        code: error,
        message: description,
        hint,
        docs: `${SITE_ORIGIN}/developers#authentication`,
    }), { status, headers: NO_STORE });
}

async function parseTokenBody(request: Request): Promise<Record<string, string> | null> {
    const contentType = (request.headers.get('Content-Type') ?? '').toLowerCase();
    try {
        if (contentType.includes('application/x-www-form-urlencoded')) {
            const params = new URLSearchParams(await request.text());
            const out: Record<string, string> = {};
            for (const [k, v] of params.entries()) out[k] = v;
            return out;
        }
        if (contentType.includes('application/json')) {
            const parsed = await request.json();
            if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
            const out: Record<string, string> = {};
            for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
                if (typeof v === 'string') out[k] = v;
            }
            return out;
        }
    } catch {
        return null;
    }
    return null;
}

export const POST: APIRoute = async ({ request }) => {
    const body = await parseTokenBody(request);
    if (!body) {
        return oauthTokenError(
            'invalid_request',
            'Request body must be valid application/x-www-form-urlencoded or application/json.',
            'Submit grant_type=authorization_code with code, code_verifier, client_id, and redirect_uri.',
        );
    }

    const grantType = body.grant_type?.trim();
    if (!grantType) {
        return oauthTokenError(
            'invalid_request',
            'Missing required parameter: grant_type.',
            'Pass grant_type=authorization_code per /.well-known/oauth-authorization-server.',
        );
    }
    if (grantType !== 'authorization_code') {
        return oauthTokenError(
            'unsupported_grant_type',
            `Unsupported grant_type: ${grantType}.`,
            'Only grant_type=authorization_code is supported.',
        );
    }
    if (!body.code?.trim() || !body.code_verifier?.trim() || !body.client_id?.trim() || !body.redirect_uri?.trim()) {
        return oauthTokenError(
            'invalid_request',
            'Missing required parameters: code, code_verifier, client_id, and redirect_uri are required.',
            'Complete the PKCE authorization_code flow starting at /api/auth/oauth/authorize.',
        );
    }

    return oauthTokenError(
        'invalid_grant',
        'Invalid or expired authorization code.',
        `Obtain a fresh authorization code via /api/auth/oauth/authorize, or use public catalog endpoints at ${SITE_ORIGIN}/api/v1/tools without authentication.`,
    );
};

export const ALL: APIRoute = ({ request }) => jsonError(
    `Method ${request.method} not allowed for /api/auth/oauth/token`,
    405,
    {
        code: 'method_not_allowed',
        hint: 'Use POST with application/x-www-form-urlencoded or application/json.',
        headers: { Allow: 'POST' },
    },
);
