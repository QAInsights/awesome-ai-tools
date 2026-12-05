/**
 * RFC 9728 OAuth 2.0 Protected Resource Metadata and shared API scope catalog.
 *
 * Shared between /.well-known/oauth-protected-resource and /api/v1/openapi.json
 * so machine-readable scope declarations stay in lockstep.
 */

export const SITE_ORIGIN = 'https://ai.dosa.dev';

export const API_SCOPES: Record<string, string> = {
    'catalog:read': 'Read public AI coding tools catalog, LLM pricing models, and metadata.',
    'stacks:read': 'Read the authenticated user AI tool stacks.',
    'stacks:write': 'Create, update, fork, and delete the authenticated user AI tool stacks.',
    'favorites:write': 'Add or remove tools in the authenticated user favorites list.',
    'follows:write': 'Follow or unfollow tools for release and update notifications.',
    'votes:write': 'Submit tool upvotes (Zaps) and community switch votes.',
    'profile:write': 'Update the authenticated user handle and public profile settings.',
    'notifications:write': 'Read and update email digest and notification preferences.',
};

export interface ProtectedResourceMetadata {
    resource: string;
    authorization_servers: string[];
    bearer_methods_supported: string[];
    scopes_supported: string[];
    resource_name: string;
    resource_documentation: string;
}

export interface AuthorizationServerMetadata {
    issuer: string;
    authorization_endpoint: string;
    token_endpoint: string;
    response_types_supported: string[];
    grant_types_supported: string[];
    code_challenge_methods_supported: string[];
    scopes_supported: string[];
    token_endpoint_auth_methods_supported: string[];
    service_documentation: string;
}

export function buildProtectedResourceMetadata(): ProtectedResourceMetadata {
    return {
        resource: SITE_ORIGIN,
        authorization_servers: [SITE_ORIGIN],
        bearer_methods_supported: [],
        scopes_supported: Object.keys(API_SCOPES),
        resource_name: 'AI Dosa (ai.dosa.dev) API',
        resource_documentation: `${SITE_ORIGIN}/api/v1/openapi.json`,
    };
}

export function buildAuthorizationServerMetadata(): AuthorizationServerMetadata {
    return {
        issuer: SITE_ORIGIN,
        authorization_endpoint: `${SITE_ORIGIN}/api/auth/oauth/authorize`,
        token_endpoint: `${SITE_ORIGIN}/api/auth/oauth/token`,
        response_types_supported: ['code'],
        grant_types_supported: ['authorization_code'],
        code_challenge_methods_supported: ['S256'],
        scopes_supported: Object.keys(API_SCOPES),
        token_endpoint_auth_methods_supported: ['none'],
        service_documentation: `${SITE_ORIGIN}/developers`,
    };
}
