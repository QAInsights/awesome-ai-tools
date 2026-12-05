/**
 * Markdown mirror of the AI Dosa API & Developer Portal (/developers.md).
 */
import type { APIRoute } from 'astro';
import { API_SCOPES, SITE_ORIGIN } from '../lib/oauth-metadata';
import { DEFAULT_LIMIT, MAX_LIMIT } from '../lib/tool-query';
import { getAllTools, getCategoriesDetailed } from '../lib/tools';

export const GET: APIRoute = () => {
    const tools = getAllTools();
    const categories = getCategoriesDetailed();

    const lines = [
        '# AI Dosa API & Developer Portal',
        '',
        `> Programmatic access to ${tools.length}+ curated AI coding tools across ${categories.length} categories on ${SITE_ORIGIN}.`,
        '',
        `Canonical page: ${SITE_ORIGIN}/developers · OpenAPI 3.1: ${SITE_ORIGIN}/api/v1/openapi.json`,
        '',
        '## Quickstart',
        '',
        '```bash',
        `# Search tools (no API key required)`,
        `curl -sS "${SITE_ORIGIN}/api/v1/tools?q=terminal&pricing=open-source&limit=5"`,
        '',
        `# Fetch a single tool by slug`,
        `curl -sS "${SITE_ORIGIN}/api/v1/tools?slug=claude-code"`,
        '',
        `# Negotiate Markdown directly on any page`,
        `curl -sS -H "Accept: text/markdown" "${SITE_ORIGIN}/"`,
        '```',
        '',
        '## Public & Authenticated Endpoints',
        '',
        `- \`GET ${SITE_ORIGIN}/api/v1/tools\` — Search/filter tools (\`q\`, \`category\`, \`pricing\`, \`tag\`, \`slug\`, \`limit\` default ${DEFAULT_LIMIT} max ${MAX_LIMIT}, \`offset\`). Public, no API key required.`,
        `- \`GET ${SITE_ORIGIN}/api/v1/models.json\` — Live & cached LLM token pricing catalog. Public.`,
        `- \`GET ${SITE_ORIGIN}/api/v1/openapi.json\` — OpenAPI 3.1 specification. Public.`,
        `- \`GET ${SITE_ORIGIN}/api/v1/count\` — Aggregate community Zap vote counts. Public.`,
        `- \`POST ${SITE_ORIGIN}/api/v1/vote\` — Submit a tool Zap vote (authenticated, scope \`votes:write\`).`,
        `- \`GET / POST ${SITE_ORIGIN}/api/stacks\` — List or create user stacks (authenticated, scopes \`stacks:read\`, \`stacks:write\`).`,
        `- \`PUT / DELETE ${SITE_ORIGIN}/api/favorites/{slug}\` — Save or remove favorites (authenticated, scope \`favorites:write\`).`,
        `- \`PUT / DELETE ${SITE_ORIGIN}/api/follows/{slug}\` — Follow or unfollow tools (authenticated, scope \`follows:write\`).`,
        `- \`GET / PATCH ${SITE_ORIGIN}/api/notifications/prefs\` — Manage email notification preferences (authenticated, scope \`notifications:write\`).`,
        '',
        '## Discovery & OAuth Metadata',
        '',
        `- OpenAPI 3.1: ${SITE_ORIGIN}/api/v1/openapi.json`,
        `- RFC 9728 Protected Resource Metadata: ${SITE_ORIGIN}/.well-known/oauth-protected-resource`,
        `- RFC 8414 Authorization Server Metadata: ${SITE_ORIGIN}/.well-known/oauth-authorization-server`,
        `- LLM Overview (llms.txt): ${SITE_ORIGIN}/llms.txt`,
        `- Full Tool Listing (llms-full.txt): ${SITE_ORIGIN}/llms-full.txt`,
        `- GitHub Organization: https://github.com/QAInsights`,
        `- Source Repository: https://github.com/QAInsights/awesome-ai-tools`,
        '',
        '## Declared Scopes',
        '',
        ...Object.entries(API_SCOPES).map(([scope, desc]) => `- \`${scope}\`: ${desc}`),
        '',
    ];

    return new Response(lines.join('\n'), {
        headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
    });
};
