import { hasLocalDevOrigin, isLocalDevRequest } from './dev-auth';

export function isSameOriginRequest(request: Request): boolean {
    const origin = request.headers.get('Origin');
    if (!origin) return false;

    try {
        return new URL(origin).origin === new URL(request.url).origin;
    } catch {
        return false;
    }
}

export function isAllowedMutationRequest(request: Request, isDev: boolean): boolean {
    return isSameOriginRequest(request)
        || (isLocalDevRequest(request, isDev) && hasLocalDevOrigin(request));
}

const API_DOCS_URL = 'https://ai.dosa.dev/api/v1/openapi.json';

export interface JsonErrorOptions {
    code?: string;
    hint?: string;
    docs?: string;
    headers?: HeadersInit;
}

const DEFAULT_ERROR_META: Record<number, { code: string; hint: string }> = {
    400: {
        code: 'bad_request',
        hint: 'Verify the request parameters and JSON payload against the OpenAPI specification.',
    },
    401: {
        code: 'unauthorized',
        hint: 'Authenticate with a valid session cookie or sign in at https://ai.dosa.dev/.',
    },
    403: {
        code: 'forbidden',
        hint: 'Ensure the request uses an allowed origin and satisfies verification or permission requirements.',
    },
    404: {
        code: 'not_found',
        hint: 'Check the endpoint path or resource identifier against https://ai.dosa.dev/api/v1/openapi.json.',
    },
    405: {
        code: 'method_not_allowed',
        hint: 'Use an HTTP method supported by this endpoint. See https://ai.dosa.dev/api/v1/openapi.json.',
    },
    429: {
        code: 'rate_limited',
        hint: 'Slow down and retry after the interval indicated by the Retry-After header.',
    },
    503: {
        code: 'service_unavailable',
        hint: 'The service is temporarily unavailable. Retry with exponential backoff.',
    },
};

export function jsonError(message: string, status: number, options: JsonErrorOptions = {}): Response {
    const defaults = DEFAULT_ERROR_META[status] ?? {
        code: 'internal_error',
        hint: 'Retry the request later or inspect https://ai.dosa.dev/api/v1/openapi.json.',
    };
    const headers = new Headers(options.headers);
    if (!headers.has('Cache-Control')) {
        headers.set('Cache-Control', 'no-store');
    }
    headers.set('Content-Type', 'application/json; charset=utf-8');

    return new Response(JSON.stringify({
        error: message,
        code: options.code ?? defaults.code,
        message,
        hint: options.hint ?? defaults.hint,
        docs: options.docs ?? API_DOCS_URL,
    }), {
        status,
        headers,
    });
}
