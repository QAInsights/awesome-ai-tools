/**
 * OpenAPI 3.1 description of the public catalog API (/api/v1/tools).
 *
 * Built from the same limit constants the route enforces, so the published
 * contract cannot drift from runtime behaviour. Served at /api/v1/openapi.json
 * for coding agents, MCP servers and API clients.
 */
import { DEFAULT_LIMIT, MAX_LIMIT, MAX_OFFSET } from './tool-query';
import { API_SCOPES, SITE_ORIGIN } from './oauth-metadata';

const SITE = SITE_ORIGIN;

const stringParam = (name: string, description: string) => ({
  name,
  in: 'query',
  required: false,
  description,
  schema: { type: 'string' },
});

const intParam = (name: string, description: string, schema: Record<string, unknown>) => ({
  name,
  in: 'query',
  required: false,
  description,
  schema: { type: 'integer', ...schema },
});

const apiErrorSchema = {
  type: 'object',
  required: ['error', 'code', 'message', 'hint', 'docs'],
  properties: {
    error: { type: 'string', description: 'Short error summary (backwards-compatible field).' },
    code: { type: 'string', description: 'Stable machine-readable error code.' },
    message: { type: 'string', description: 'Human- and agent-readable error message.' },
    hint: { type: 'string', description: 'Actionable resolution hint for recovering from the error.' },
    docs: { type: 'string', format: 'uri', description: 'Link to the API specification or documentation.' },
  },
};

const errorResponse = (description: string) => ({
  description,
  content: {
    'application/json': {
      schema: { $ref: '#/components/schemas/ApiError' },
    },
  },
});

const catalogTool = {
  type: 'object',
  required: ['slug', 'name', 'category', 'detailUrl', 'markdownUrl'],
  properties: {
    slug: { type: 'string' },
    name: { type: 'string' },
    company: { type: 'string' },
    category: { type: 'string' },
    categorySlug: { type: 'string' },
    pricing: { type: 'string' },
    pricingDetail: { type: ['string', 'null'] },
    summary: { type: 'string' },
    bestFor: { type: ['string', 'null'] },
    notIdealFor: { type: ['string', 'null'] },
    verdict: { type: ['string', 'null'] },
    keyFeatures: { type: 'array', items: { type: 'string' } },
    tags: { type: 'array', items: { type: 'string' } },
    officialUrl: { type: ['string', 'null'], format: 'uri' },
    detailUrl: { type: 'string', format: 'uri' },
    markdownUrl: { type: 'string', format: 'uri' },
    lastUpdated: { type: ['string', 'null'] },
  },
};

export function buildOpenApiSpec() {
  return {
    openapi: '3.1.0',
    info: {
      title: 'ai.dosa.dev Catalog API',
      version: '1.1.0',
      description: 'CORS-enabled API for the AI Dosa curated catalog of AI coding tools. Public catalog read endpoints require no authentication; authenticated endpoints use the first-party aat_session cookie and document least-privilege scopes mirrored in /.well-known/oauth-protected-resource (RFC 9728). All errors return structured JSON.',
      license: { name: 'Attribution requested - link the tool detail page when citing' },
    },
    servers: [{ url: SITE }],
    paths: {
      '/api/v1/tools': {
        get: {
          operationId: 'searchTools',
          summary: 'Search and filter catalog tools, or fetch one tool by slug',
          security: [{}],
          'x-required-scopes': ['catalog:read'],
          parameters: [
            stringParam('slug', 'Return exactly one tool ({ tool }) instead of a list. 404 if unknown.'),
            stringParam('q', 'Free-text search over name, slug, company, tags, summary, best-for and key features. Exact slug/name matches rank first.'),
            stringParam('category', 'Category slug or name, e.g. "cli-agents". Names also match as a case-insensitive substring.'),
            stringParam('pricing', 'Pricing model: "free", "open-source", or an exact value such as "freemium".'),
            stringParam('tag', 'Filter to tools with a tag equal to or containing this value (case-insensitive).'),
            intParam('limit', 'Page size.', { default: DEFAULT_LIMIT, minimum: 1, maximum: MAX_LIMIT }),
            intParam('offset', 'Number of results to skip.', { default: 0, minimum: 0, maximum: MAX_OFFSET }),
          ],
          responses: {
            200: {
              description: 'A page of tools, or a single tool when `slug` is given.',
              content: {
                'application/json': {
                  schema: {
                    oneOf: [
                      {
                        type: 'object',
                        required: ['total', 'limit', 'offset', 'tools'],
                        properties: {
                          total: { type: 'integer' },
                          limit: { type: 'integer' },
                          offset: { type: 'integer' },
                          tools: { type: 'array', items: { $ref: '#/components/schemas/CatalogTool' } },
                        },
                      },
                      {
                        type: 'object',
                        required: ['tool'],
                        properties: { tool: { $ref: '#/components/schemas/CatalogTool' } },
                      },
                    ],
                  },
                },
              },
            },
            404: errorResponse('Unknown slug.'),
            405: errorResponse('HTTP method not allowed.'),
          },
        },
      },
      '/api/v1/predictions': {
        get: {
          operationId: 'getPredictionVotes',
          summary: 'Read community votes for the calendar predictions',
          security: [{}],
          responses: {
            200: {
              description: 'Yes/no vote counts and the current visitor’s picks.',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/PredictionVotes' },
                },
              },
            },
            503: errorResponse('Prediction voting is temporarily unavailable.'),
          },
        },
        post: {
          operationId: 'setPredictionVote',
          summary: 'Set, change, or remove a vote on a calendar prediction',
          security: [{}],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['prediction', 'vote', 'token'],
                  properties: {
                    prediction: { type: 'string', description: 'ID of a calendar entry with prediction confidence.' },
                    vote: { type: ['string', 'null'], enum: ['yes', 'no', null], description: 'Choose yes or no, or null to remove your vote.' },
                    token: { type: 'string', description: 'Cloudflare Turnstile verification token.' },
                  },
                },
              },
            },
          },
          responses: {
            200: { description: 'Prediction vote recorded; returns updated counts and the current visitor’s picks.' },
            400: errorResponse('Invalid prediction or vote.'),
            403: errorResponse('Invalid request origin or Turnstile verification failed.'),
            429: errorResponse('Rate limit exceeded.'),
            503: errorResponse('Prediction voting is temporarily unavailable.'),
          },
        },
      },
      '/api/v1/vote': {
        post: {
          operationId: 'castToolVote',
          summary: 'Submit a Zap upvote for a tool (authenticated)',
          security: [{ sessionCookie: [] }],
          'x-required-scopes': ['votes:write'],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['tool_id', 'cf_token'],
                  properties: {
                    tool_id: { type: 'string', description: 'Canonical tool identifier (lowercase company-name key).' },
                    cf_token: { type: 'string', description: 'Cloudflare Turnstile verification token.' },
                  },
                },
              },
            },
          },
          responses: {
            200: { description: 'Vote recorded.' },
            400: errorResponse('Invalid tool_id or duplicate vote.'),
            401: errorResponse('Authentication required.'),
            403: errorResponse('Invalid origin or Turnstile verification failed.'),
            429: errorResponse('Rate limit exceeded.'),
            503: errorResponse('Voting temporarily unavailable.'),
          },
        },
      },
      '/api/stacks': {
        get: {
          operationId: 'listUserStacks',
          summary: 'List stacks owned by the authenticated user',
          security: [{ sessionCookie: [] }],
          'x-required-scopes': ['stacks:read'],
          responses: {
            200: { description: 'Authenticated user stacks.' },
            401: errorResponse('Authentication required.'),
          },
        },
        post: {
          operationId: 'createUserStack',
          summary: 'Create a new AI tool stack',
          security: [{ sessionCookie: [] }],
          'x-required-scopes': ['stacks:write'],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['title'],
                  properties: {
                    title: { type: 'string', maxLength: 80, description: 'Display title for the stack.' },
                    description: { type: ['string', 'null'], maxLength: 280, description: 'Optional short description.' },
                    slug: { type: 'string', maxLength: 60, description: 'Optional URL slug (auto-generated from title when omitted).' },
                  },
                },
              },
            },
          },
          responses: {
            201: { description: 'Stack created.' },
            400: errorResponse('Invalid stack payload.'),
            401: errorResponse('Authentication required.'),
            403: errorResponse('Invalid request origin.'),
            409: errorResponse('Per-user stack limit reached.'),
            429: errorResponse('Rate limit exceeded.'),
          },
        },
      },
      '/api/favorites/{slug}': {
        put: {
          operationId: 'addFavorite',
          summary: 'Save a tool to the authenticated user favorites',
          security: [{ sessionCookie: [] }],
          'x-required-scopes': ['favorites:write'],
          parameters: [{ name: 'slug', in: 'path', required: true, schema: { type: 'string' } }],
          responses: {
            200: { description: 'Tool already saved in favorites.' },
            201: { description: 'Tool saved to favorites.' },
            400: errorResponse('Invalid tool slug.'),
            401: errorResponse('Authentication required.'),
            403: errorResponse('Invalid request origin.'),
          },
        },
        delete: {
          operationId: 'removeFavorite',
          summary: 'Remove a tool from the authenticated user favorites',
          security: [{ sessionCookie: [] }],
          'x-required-scopes': ['favorites:write'],
          parameters: [{ name: 'slug', in: 'path', required: true, schema: { type: 'string' } }],
          responses: {
            204: { description: 'Tool removed from favorites.' },
            401: errorResponse('Authentication required.'),
            403: errorResponse('Invalid request origin.'),
          },
        },
      },
      '/api/follows/{slug}': {
        put: {
          operationId: 'followTool',
          summary: 'Follow a tool for updates',
          security: [{ sessionCookie: [] }],
          'x-required-scopes': ['follows:write'],
          parameters: [{ name: 'slug', in: 'path', required: true, schema: { type: 'string' } }],
          responses: {
            200: { description: 'Tool already followed.' },
            201: { description: 'Tool followed.' },
            400: errorResponse('Invalid tool slug.'),
            401: errorResponse('Authentication required.'),
            403: errorResponse('Invalid request origin.'),
          },
        },
      },
      '/api/notifications/prefs': {
        get: {
          operationId: 'getNotificationPrefs',
          summary: 'Read notification preferences for the authenticated user',
          security: [{ sessionCookie: [] }],
          'x-required-scopes': ['notifications:write'],
          responses: {
            200: { description: 'Current notification preferences.' },
            401: errorResponse('Authentication required.'),
          },
        },
      },
    },
    components: {
      securitySchemes: {
        sessionCookie: {
          type: 'apiKey',
          in: 'cookie',
          name: 'aat_session',
          description: `First-party session cookie issued after GitHub, Google, or email OTP sign-in. Declared least-privilege scopes are published at ${SITE}/.well-known/oauth-protected-resource (RFC 9728).`,
          'x-scopes': API_SCOPES,
        },
      },
      schemas: {
        CatalogTool: catalogTool,
        PredictionVotes: {
          type: 'object',
          required: ['counts', 'mine'],
          properties: {
            counts: {
              type: 'object',
              additionalProperties: {
                type: 'object',
                required: ['yes', 'no'],
                properties: {
                  yes: { type: 'integer', minimum: 0 },
                  no: { type: 'integer', minimum: 0 },
                },
              },
            },
            mine: {
              type: 'object',
              additionalProperties: { type: 'string', enum: ['yes', 'no'] },
            },
          },
        },
        ApiError: apiErrorSchema,
      },
    },
  };
}
