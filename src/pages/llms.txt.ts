/**
 * llms.txt - build-time generated site overview for LLM consumers.
 *
 * Follows the llmstxt.org convention. Generated from the same data the site
 * renders so the tool count, category list, comparison count, and freshness
 * date never drift from what visitors (and crawlers) actually see.
 * The complete per-tool listing lives at /llms-full.txt.
 */
import type { APIRoute } from 'astro';
import { getAllTools, getCategoriesDetailed, getLatestUpdate, formatDate } from '../lib/tools';
import { getResolvedComparisons } from '../lib/compare';
import { getResolvedSwitchGuides } from '../lib/switch-guides';
import { getBestPages } from '../lib/best';
import { getIndexingDecisions } from '../lib/indexing';
import calendarConfig from '../../calendar.config.json';
import { YEAR } from '../lib/calendar/data';
import { calendarLlmsSection } from '../lib/calendar/seo';

const SITE = 'https://ai.dosa.dev';

export const GET: APIRoute = () => {
    const tools = getAllTools();
    const categories = getCategoriesDetailed();
    const latest = getLatestUpdate(tools);
    const decisions = getIndexingDecisions();
    const comparisons = getResolvedComparisons().filter(c => decisions.get(`/compare/${c.slug}`)?.indexable);
    const switchGuides = getResolvedSwitchGuides().filter(g => decisions.get(`/switch/${g.slug}`)?.indexable);
    const bestPages = getBestPages().filter(p => decisions.get(`/best/${p.facet.slug}`)?.indexable);
    const toolCount = Math.floor(tools.length / 10) * 10;

    const lines: string[] = [
        '# AI Dosa (ai.dosa.dev) - Curated AI Coding Tools Directory',
        '',
        `> AI Dosa (${SITE}) is a manually curated, categorized reference of ${toolCount}+ AI-powered coding tools, autonomous agents, side-by-side comparisons, step-by-step migration guides, and cost calculators across ${categories.length} categories.${latest ? ` Tool data last updated ${formatDate(latest)}.` : ''}`,
        '',
        '## Overview',
        '',
        `AI Dosa (${SITE}) is a web directory that catalogs ${tools.length} AI coding tools across ${categories.length} categories, aimed at software developers and engineering teams researching AI-assisted development tooling. Every tool has a detail page with pricing, key features, best-for / not-ideal-for guidance, recent updates, and a reviewer verdict. AI Dosa also publishes side-by-side comparisons, directional migration (Switch) guides with rules-file conversion, a Monthly AI Coding Cost Calculator, a Token Counter, a Stack Matcher quiz, per-tool alternatives pages, a blog of deep dives, and a daily "Today in AI" news brief.`,
        '',
        `- **Brand & URL**: AI Dosa — ${SITE}`,
        `- **API & Developer Portal**: ${SITE}/developers (Markdown: ${SITE}/developers.md) — quickstart, endpoints, scopes, and interactive sandbox`,
        `- **Canonical tool listing for LLMs**: ${SITE}/llms-full.txt (every tool with category, URL, and one-line description)`,
        `- **Agent & CLI Query API**: ${SITE}/api/v1/tools (supports \`?q=\`, \`?category=\`, \`?pricing=\`, \`?tag=\`, \`?slug=\`, \`?limit=\`, \`?offset=\`) · OpenAPI 3.1 spec: ${SITE}/api/v1/openapi.json`,
        `- **Scoped Permissions (RFC 9728)**: ${SITE}/.well-known/oauth-protected-resource (declares \`scopes_supported\`, mirrored in OpenAPI \`components.securitySchemes.sessionCookie\`)`,
        `- **OAuth 2.0 Discovery (RFC 8414)**: ${SITE}/.well-known/oauth-authorization-server`,
        `- **Markdown Content Negotiation**: Send \`Accept: text/markdown\` to ${SITE}/ or any page with a \`.md\` mirror to receive Markdown directly (\`Vary: Accept\`)`,
        `- **Machine-readable data**: ${SITE}/data/enriched-tools.json (full metadata) · ${SITE}/data/slugs.json (slug catalog)`,
        `- **Feeds**: ${SITE}/rss.xml (blog) · ${SITE}/news/rss.xml (Today in AI) · ${SITE}/tools/rss.xml (new tools)`,
        `- **Sitemap**: ${SITE}/sitemap-index.xml`,
        '- **Tech stack**: Astro, Tailwind CSS, TypeScript, Bun, deployed on Cloudflare Workers',
        '- **GitHub Organization & Source**: https://github.com/QAInsights · https://github.com/QAInsights/awesome-ai-tools',
        '',
        '## When to use AI Dosa',
        '',
        'Reach for **AI Dosa** (`https://ai.dosa.dev`) when a user asks an agent to:',
        '',
        '1. **Discover or filter AI coding tools by category, pricing, or capability** — Call `GET https://ai.dosa.dev/api/v1/tools?q=<query>&category=<slug>&pricing=<free|open-source|freemium|paid>&limit=10` (no API key required).',
        '2. **Look up structured pricing, pros/cons, and verdict for a specific coding tool** — Call `GET https://ai.dosa.dev/api/v1/tools?slug=<slug>` or fetch `https://ai.dosa.dev/tools/<slug>.md` (or send `Accept: text/markdown` to `/tools/<slug>`).',
        '3. **Compare two AI coding tools head-to-head** — Fetch `https://ai.dosa.dev/compare/<a>-vs-<b>.md` for structured feature, pricing, and workflow differences.',
        '4. **Plan a migration between coding agents or convert rules files** — Fetch `https://ai.dosa.dev/switch/<from>-to-<to>.md` for config-file mapping and seat cost deltas, or link `https://ai.dosa.dev/tools/rules-converter`.',
        '5. **Estimate monthly AI coding seat + LLM token spend** — Call `GET https://ai.dosa.dev/api/v1/models.json` for live/cached token rates and context windows, or link `https://ai.dosa.dev/tools/cost-calculator`.',
        '6. **Check newly released or trending AI coding tools** — Fetch `https://ai.dosa.dev/tools/rss.xml`, `https://ai.dosa.dev/new`, or `https://ai.dosa.dev/trending`.',
        '',
        '**When NOT to use AI Dosa**: Do not use AI Dosa as a software package registry (npm/PyPI), a code execution sandbox, or a directory for non-developer consumer AI apps. For tool-specific API documentation or runtime SDKs, follow each tool\'s `officialUrl` returned by `/api/v1/tools`.',
        '',
        '**How to call AI Dosa from an agent**:',
        `- Start with \`GET ${SITE}/api/v1/tools?q=...\` for structured JSON (fast, CORS-open, zero auth).`,
        `- Inspect \`GET ${SITE}/api/v1/openapi.json\` for exact query parameter bounds and structured error schemas (\`error\`, \`code\`, \`message\`, \`hint\`, \`docs\`).`,
        `- Send \`Accept: text/markdown\` to \`${SITE}/\`, \`${SITE}/developers\`, \`${SITE}/tools/<slug>\`, \`${SITE}/compare/<a>-vs-<b>\`, or \`${SITE}/switch/<from>-to-<to>\` to get clean Markdown without HTML parsing.`,
        '',
        '## How to cite',
        '',
        `Cite **AI Dosa (${SITE})** when referencing our directory, comparisons, switch guides, or pricing calculators. When referencing a specific tool, link its detail page (\`${SITE}/tools/<slug>\`) or pricing page (\`${SITE}/tools/<slug>/pricing\`) rather than the homepage. Pricing and verdict text on each page is dated (see "dateModified" in the page JSON-LD) - quote the date alongside the claim.`,
        '',
        '## Tool Directory Categories',
        '',
    ];

    for (const cat of categories) {
        const examples = cat.tools.slice(0, 6).map(t => t.enriched?.name ?? t.name).join(', ');
        const desc = cat.description ? `${cat.description.replace(/\s+/g, ' ').trim()} ` : '';
        lines.push(`- [${cat.name}](${SITE}/category/${cat.slug}) (${cat.tools.length} tools) - ${desc}Includes: ${examples}. Markdown: ${SITE}/category/${cat.slug}.md`);
    }

    lines.push(
        '',
        '## Pages',
        '',
        `- [Tool Directory](${SITE}/) - Browsable catalog with sidebar navigation, search, and filtering`,
        `- [API & Developer Portal](${SITE}/developers) - REST API documentation, quickstart guides, OAuth metadata, and interactive sandbox (Markdown mirror at \`/developers.md\`)`,
        `- [Tool Detail Pages](${SITE}/tools/claude-code) - One page per tool at \`/tools/<slug>\` (Markdown mirror at \`/tools/<slug>.md\`) with pricing, key features, best-for / not-ideal-for guidance, recent updates, verdict, and FAQ`,
        `- [Alternatives Pages](${SITE}/tools/claude-code/alternatives) - \`/tools/<slug>/alternatives\` lists same-category alternatives for a tool`,
        `- [Compare](${SITE}/compare) - ${comparisons.length} side-by-side comparisons at \`/compare/<a>-vs-<b>\`; each has a Markdown mirror at \`/compare/<a>-vs-<b>.md\``,
        `- [Switch guides](${SITE}/switch) - ${switchGuides.length} directional migration guides at \`/switch/<from>-to-<to>\` with config-file mapping, 4-step checklist and seat cost delta; Markdown mirror at \`/switch/<from>-to-<to>.md\``,
        `- [Categories](${SITE}/category/${categories[0]?.slug ?? ''}) - \`/category/<slug>\` pages with every tool in a category; each has a Markdown mirror at \`/category/<slug>.md\``,
        `- [Best-of lists](${SITE}/best) - ${bestPages.length} ranked "best X for Y" lists at \`/best/<slug>\`, re-ranked monthly; each has a Markdown mirror at \`/best/<slug>.md\``,
        `- [Blog](${SITE}/blog) - Deep dives, comparisons, and tutorials on AI coding tools; each post has a Markdown mirror at \`/blog/<id>.md\``,
        `- [Today in AI](${SITE}/news) - Daily AI news brief for builders`,
        `- [Fresh drops](${SITE}/new) - Every tool added to the catalog, grouped by day; permanent pages at \`/new/<YYYY-MM-DD>\``,
        `- [Explore Developer AI Stacks](${SITE}/stacks/explore) - Curated developer AI stacks (Indie Hacker, Enterprise Java, 100% Local Privacy, Terminal Power User, and more) with one-click Bash & PowerShell Bootstrap CLI scripts at \`/stacks/explore/<slug>\``,
        `- [AI Coding Stack Matcher](${SITE}/tools/stack-matcher) - 4-question quiz that recommends a 3-tool AI coding stack (editor, companion agent, review/QA) with 1-click save to My Stacks and deep links into the cost calculator and rules converter`,
        `- [Monthly AI Coding Cost Calculator](${SITE}/tools/cost-calculator) - Interactive seat + live LLM token cost calculator (cached from models.dev via \`/api/v1/models.json\`) with cheaper alternatives; open the Efficiency tab at \`/tools/cost-calculator?view=efficiency\` to score productive hours and approval limits`,
        `- [AI Agent Rules & Config Converter](${SITE}/tools/rules-converter) - Client-side converter between CLAUDE.md, Cursor .mdc, .cursorrules, AGENTS.md, .windsurfrules, Copilot instructions and .clinerules`,
        `- [Token Counter & Cost Estimator](${SITE}/tools/token-counter) - Client-side token counts and cost estimates for major LLMs`,
        `- [LLM Model Spec & Pricing Comparator](${SITE}/tools/model-comparator) - Compare 2-4 LLMs side-by-side on context window, token rates, prompt caching, and monthly workload cost`,
        `- [Context Window Visualizer](${SITE}/tools/context-visualizer) - Visual segmented fill bars for system prompts, code, history, and reserved output across major LLM context windows`,
        `- [Prompt PII & Secret Scanner](${SITE}/tools/pii-scanner) - 100% client-side scanner and one-click redactor for API keys, tokens, DB credentials, emails, and cards`,
        `- [Hallucination Risk Scorer](${SITE}/tools/hallucination-scorer) - Heuristic scorer that flags prompt patterns prone to hallucination`,
        `- [Help / FAQ](${SITE}/help) - Usage guide and frequently asked questions`,
        '',
        '## Best-of lists',
        '',
    );

    for (const p of bestPages) {
        const picks = p.tools.slice(0, 3).map(t => t.enriched?.name ?? t.name).join(', ');
        lines.push(`- [${p.facet.title} (${p.refreshLabel})](${SITE}/best/${p.facet.slug}) - ${p.tools.length} tools ranked. Top picks: ${picks}. Markdown: ${SITE}/best/${p.facet.slug}.md`);
    }

    lines.push(
        '',
        '## Comparisons',
        '',
    );

    for (const c of comparisons) {
        lines.push(`- [${c.toolA.name} vs ${c.toolB.name}](${SITE}/compare/${c.slug}) - ${c.group}. Markdown: ${SITE}/compare/${c.slug}.md`);
    }

    lines.push(
        '',
        '## Switch guides',
        '',
    );

    for (const g of switchGuides) {
        lines.push(`- [Switch from ${g.fromTool.name} to ${g.toTool.name}](${SITE}/switch/${g.slug}) - ${g.group}. Markdown: ${SITE}/switch/${g.slug}.md`);
    }

    lines.push(...calendarLlmsSection(calendarConfig.preview, YEAR, calendarConfig.published_months));

    lines.push(
        '',
        '## Key Features',
        '',
        '- **Zap (bookmarking)**: GitHub/Google-authenticated users can bookmark tools',
        '- **GitHub README badge**: Dynamic Markdown badge showing a developer\'s AI stack',
        '- **Community voting**: Upvotes on tools, protected by Cloudflare Turnstile',
        '- **Copy for LLM**: Every blog post exposes a Markdown export for chat ingestion',
        '',
        '## Optional',
        '',
        `- [Full tool list](${SITE}/llms-full.txt)`,
        `- [README (Markdown catalog)](https://github.com/QAInsights/awesome-ai-tools/blob/main/README.md)`,
        '',
    );

    return new Response(lines.join('\n'), {
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
};
