/**
 * Curated comparison pages data layer.
 *
 * Reads data/comparisons.json (hand-picked high-intent pairs) and resolves
 * each pair against the build-time tool data (README seed + enriched JSON).
 * Everything here runs at build time - comparison pages never fetch data
 * client-side, so search engines and AI crawlers see the full content.
 */

import alternativesPicksJson from '../../data/alternatives-picks.json';
import comparisonsJson from '../../data/comparisons.json';
import curatedAlternativesJson from '../../data/curated-alternatives.json';
import { getAlternativesFor, getAllTools, getToolBySlug, type Tool } from './tools';
import { isRecommendationCandidate } from './tool-availability.js';

export interface Comparison {
    slug: string;
    a: string;
    b: string;
    group: string;
    /** "generated" for pairs proposed by scripts/generate-comparisons.ts; absent for hand-curated pairs. */
    source?: 'generated';
}

export interface ResolvedComparison extends Comparison {
    toolA: Tool;
    toolB: Tool;
    lastUpdated: string | null;
}

let _comparisons: Comparison[] | null = null;

export function getComparisons(): Comparison[] {
    if (_comparisons) return _comparisons;
    _comparisons = comparisonsJson as Comparison[];
    return _comparisons!;
}

export function resolveComparison(comparison: Comparison): ResolvedComparison | null {
    const toolA = getToolBySlug(comparison.a);
    const toolB = getToolBySlug(comparison.b);
    if (!toolA || !toolB) return null;

    const latest = [toolA.enriched?.lastUpdated, toolB.enriched?.lastUpdated]
        .filter((d): d is string => Boolean(d))
        .map(d => ({ raw: d, time: new Date(d).getTime() }))
        .filter(d => !isNaN(d.time))
        .sort((a, b) => a.time - b.time)
        .at(-1);
    return { ...comparison, toolA, toolB, lastUpdated: latest?.raw ?? null };
}

export function getResolvedComparisons(): ResolvedComparison[] {
    return getComparisons()
        .map(resolveComparison)
        .filter((c): c is ResolvedComparison => c !== null);
}

/** All curated comparisons that include the given tool slug. */
export function getComparisonsForTool(toolSlug: string): Comparison[] {
    return getComparisons().filter(c => c.a === toolSlug || c.b === toolSlug);
}

export function rankAlternatives(alternatives: Tool[], comparedSlugs: ReadonlySet<string>, picks: Tool[] = []): Tool[] {
    const pickedSlugs = new Set(picks.map(t => t.slug));
    const rest = alternatives
        .filter(t => !pickedSlugs.has(t.slug))
        .sort((a, b) => Number(comparedSlugs.has(b.slug)) - Number(comparedSlugs.has(a.slug)));
    return [...picks, ...rest];
}

const alternativePicks: Readonly<Record<string, Readonly<Record<string, number>>>> = alternativesPicksJson.picks;
const curatedAlternatives = new Map<string, readonly string[]>(Object.entries(curatedAlternativesJson.alternatives));

export function getCuratedAlternativeSlugs(slug: string): readonly string[] {
    return curatedAlternatives.get(slug) ?? [];
}

export function getRankedAlternativesFor(
    tool: Tool,
    counts = alternativePicks[tool.slug] ?? {},
    curatedSlugs = getCuratedAlternativeSlugs(tool.slug),
): Tool[] {
    const resolvePick = (slug: string): Tool[] => {
        const pick = getToolBySlug(slug);
        return pick && pick.slug !== tool.slug && isRecommendationCandidate(pick) ? [pick] : [];
    };
    const picks = Object.entries(counts)
        .sort(([, a], [, b]) => b - a)
        .flatMap(([slug]) => resolvePick(slug));
    const comparedSlugs = new Set(getComparisonsForTool(tool.slug).map(c => c.a === tool.slug ? c.b : c.a));
    return rankAlternatives(getAlternativesFor(tool), comparedSlugs, picks.length ? picks : [...new Set(curatedSlugs)].flatMap(resolvePick));
}

let _topCompared: Tool[] | null = null;

/**
 * The most-compared tools - curated comparison frequency is a proxy for
 * high-intent "X alternatives" queries; generated pairs are excluded.
 * Ordered by comparison count desc; ties keep README order (getAllTools order - Array.sort is stable).
 */
export function getTopComparedTools(limit = 20): Tool[] {
    if (!_topCompared) {
        const counts = new Map<string, number>();
        for (const c of getComparisons()) {
            if (c.source === 'generated') continue;
            counts.set(c.a, (counts.get(c.a) ?? 0) + 1);
            counts.set(c.b, (counts.get(c.b) ?? 0) + 1);
        }
        _topCompared = getAllTools()
            .filter(t => counts.has(t.slug))
            .sort((a, b) => (counts.get(b.slug) ?? 0) - (counts.get(a.slug) ?? 0));
    }
    return _topCompared.slice(0, limit);
}

let _alternativesPageTools: Tool[] | null = null;
let _alternativesPageSlugs: Set<string> | null = null;

/**
 * Tools that get /tools/{slug}/alternatives: every tool with at least one
 * same-category alternative, most-compared first. Thin pages are noindexed
 * by the indexing rules rather than left ungenerated.
 */
export function getAlternativesPageTools(): Tool[] {
    if (!_alternativesPageTools) {
        const ranked = getTopComparedTools(getAllTools().length);
        const rankedSlugs = new Set(ranked.map(t => t.slug));
        _alternativesPageTools = [...ranked, ...getAllTools().filter(t => !rankedSlugs.has(t.slug))]
            .filter(t => getAlternativesFor(t).length > 0);
    }
    return _alternativesPageTools;
}

/** Whether /tools/{slug}/alternatives is generated for this tool. */
export function hasAlternativesPage(slug: string): boolean {
    _alternativesPageSlugs ??= new Set(getAlternativesPageTools().map(t => t.slug));
    return _alternativesPageSlugs.has(slug);
}

let _topPricing: Tool[] | null = null;
let _topPricingSlugs: Set<string> | null = null;

export const DEFAULT_PRICING_PAGE_LIMIT = 270;
const PRICING_PLACEHOLDERS = new Set(['', '-', 'n/a', 'na', 'none', 'null', 'tbd', 'todo', 'unknown', 'undefined']);
const COMMERCIAL_PRICING_TYPES = new Set(['paid', 'freemium', 'enterprise']);
const MIN_FREE_PRICING_DETAIL_LEN = 40;

function hasPricingText(value: string | undefined): boolean {
    if (typeof value !== 'string') return false;
    return !PRICING_PLACEHOLDERS.has(value.replace(/\s+/g, ' ').trim().toLowerCase());
}

/**
 * Rank and select tools for /tools/{slug}/pricing:
 *   1. Hand-compared tools (preserves all legacy top pricing pages first)
 *   2. Commercial pricing models (freemium, paid, enterprise) with full pricing detail
 *   3. Free / open-source tools with substantive pricing detail (BYOK/self-hosting/tier notes)
 */
export function selectPricingTools(
    allTools: Tool[],
    comparedOrder: Tool[],
    limit = DEFAULT_PRICING_PAGE_LIMIT,
): Tool[] {
    const comparedSlugs = new Set(comparedOrder.map(t => t.slug));
    const eligible = (tool: Tool) =>
        isRecommendationCandidate(tool)
        && hasPricingText(tool.enriched?.pricing)
        && hasPricingText(tool.enriched?.pricingDetail)
        && hasPricingText(tool.enriched?.lastUpdated);

    const compared = comparedOrder.filter(eligible);
    const rest = allTools.filter(t => !comparedSlugs.has(t.slug) && eligible(t));
    const commercial = rest.filter(t => COMMERCIAL_PRICING_TYPES.has((t.enriched?.pricing ?? '').toLowerCase()));
    const detailedFree = rest.filter(t =>
        !COMMERCIAL_PRICING_TYPES.has((t.enriched?.pricing ?? '').toLowerCase())
        && (t.enriched?.pricingDetail?.trim().length ?? 0) >= MIN_FREE_PRICING_DETAIL_LEN,
    );

    return [...compared, ...commercial, ...detailedFree].slice(0, limit);
}

/**
 * Tools that get /tools/{slug}/pricing: most-compared tools first, then
 * commercial (freemium/paid/enterprise) tools, then free/OSS tools with
 * substantive pricing details (BYOK, self-hosting, or enterprise notes).
 */
export function getTopPricingTools(limit = DEFAULT_PRICING_PAGE_LIMIT): Tool[] {
    if (!_topPricing) {
        const allTools = getAllTools();
        _topPricing = selectPricingTools(allTools, getTopComparedTools(allTools.length), allTools.length);
    }
    return _topPricing.slice(0, limit);
}

/** Whether /tools/{slug}/pricing is generated for this tool. */
export function hasPricingPage(slug: string): boolean {
    _topPricingSlugs ??= new Set(getTopPricingTools().map(t => t.slug));
    return _topPricingSlugs.has(slug);
}

export function humanizePricing(val?: string): string {
    if (!val) return 'Unknown';
    const map: Record<string, string> = { free: 'Free', freemium: 'Freemium', paid: 'Paid', open_source: 'Open Source', 'open-source': 'Open Source', oss: 'Open Source', enterprise: 'Enterprise' };
    return map[val.toLowerCase()] ?? (val.charAt(0).toUpperCase() + val.slice(1));
}

export function truncate(str: string | undefined, max: number): string {
    const s = String(str ?? '').replace(/\s+/g, ' ').trim();
    if (s.length <= max) return s;
    return s.slice(0, max - 1).trimEnd() + '…';
}

/** Ensure a clause ends with sentence punctuation before joining clauses. */
function asSentence(s: string): string {
    return /[.!?…]$/.test(s) ? s : s + '.';
}

/** AEO FAQs derived strictly from enriched data - no invented claims. */
export function buildComparisonFaqs(toolA: Tool, toolB: Tool): { q: string; a: string }[] {
    const a = toolA.enriched;
    const b = toolB.enriched;
    const faqs: { q: string; a: string }[] = [];

    if (a?.pricing || b?.pricing) {
        const parts = [
            a?.pricing ? `${toolA.name} is ${humanizePricing(a.pricing)}` : null,
            b?.pricing ? `${toolB.name} is ${humanizePricing(b.pricing)}` : null,
        ].filter(Boolean);
        faqs.push({
            q: `Is ${toolA.name} or ${toolB.name} free?`,
            a: `${parts.join('; ')}. Check each tool's detail page for full pricing breakdowns.`,
        });
    }

    if (a?.bestFor && b?.bestFor) {
        faqs.push({
            q: `Which should I choose, ${toolA.name} or ${toolB.name}?`,
            a: `${asSentence(`${toolA.name} is best for ${truncate(a.bestFor, 200)}`)} ${asSentence(`${toolB.name} is best for ${truncate(b.bestFor, 200)}`)}`,
        });
    }

    faqs.push({
        q: `What is the main difference between ${toolA.name} and ${toolB.name}?`,
        a: `${toolA.name} (${toolA.company}) is listed as ${toolA.categoryClean}; ${toolB.name} (${toolB.company}) is listed as ${toolB.categoryClean}. ${asSentence(truncate(a?.description ?? toolA.notes, 180))} By contrast, ${asSentence(truncate(b?.description ?? toolB.notes, 180))}`,
    });

    return faqs;
}

const SITE = 'https://ai.dosa.dev';
const oneLine = (s?: string) => (s ?? '').replace(/\s+/g, ' ').trim();
const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);

/** One-paragraph "which should I pick" answer built from pricing and bestFor. */
export function comparisonQuickAnswer(toolA: Tool, toolB: Tool): string {
    const pick = (t: Tool) => {
        const pricing = t.enriched?.pricing ? ` (${humanizePricing(t.enriched.pricing)})` : '';
        const bestFor = t.enriched?.bestFor ? ` is best for ${lowerFirst(truncate(t.enriched.bestFor, 200))}` : ` is listed as ${t.categoryClean}`;
        return asSentence(`${t.name}${pricing}${bestFor}`);
    };
    return `${pick(toolA)} ${pick(toolB)}`;
}

/** Markdown mirror of a comparison page (/compare/<slug>.md) for LLM and answer-engine consumers. */
export function comparisonMarkdown(c: ResolvedComparison): string {
    const { toolA, toolB } = c;
    const cell = (s?: string) => oneLine(s).replace(/\|/g, '\\|') || '-';
    const row = (label: string, pick: (t: Tool) => string | undefined) => `| ${label} | ${cell(pick(toolA))} | ${cell(pick(toolB))} |`;
    const lines = [
        `# ${toolA.name} vs ${toolB.name}`,
        '',
        `> Side-by-side comparison of ${toolA.name} (${toolA.company}) and ${toolB.name} (${toolB.company}): pricing, key features, ideal use cases and verdicts.`,
        '',
        `Source: ${SITE}/compare/${c.slug} · ${c.group}${c.lastUpdated ? ` · Updated ${c.lastUpdated}` : ''} · Published by dosa.dev`,
        '',
        '## Quick answer',
        '',
        comparisonQuickAnswer(toolA, toolB),
        '',
        '## Comparison table',
        '',
        `| | [${cell(toolA.name)}](${SITE}/tools/${toolA.slug}) | [${cell(toolB.name)}](${SITE}/tools/${toolB.slug}) |`,
        '|---|---|---|',
        row('Company', t => t.company),
        row('Category', t => t.categoryClean),
        row('Pricing', t => humanizePricing(t.enriched?.pricing)),
        row('Best for', t => t.enriched?.bestFor),
        row('Not ideal for', t => t.enriched?.notIdealFor),
        row('Verdict', t => t.enriched?.verdict),
        '',
        '## Key features',
        '',
    ];
    for (const t of [toolA, toolB]) {
        lines.push(`### ${t.name}`, '', ...(t.enriched?.keyFeatures ?? []).map(f => `- ${oneLine(f)}`), '');
    }
    lines.push('## FAQ', '');
    for (const f of buildComparisonFaqs(toolA, toolB)) lines.push(`### ${f.q}`, '', f.a, '');
    lines.push('## Links', '');
    for (const t of [toolA, toolB]) {
        lines.push(`- ${t.name} review: ${SITE}/tools/${t.slug}`);
        if (hasAlternativesPage(t.slug)) lines.push(`- ${t.name} alternatives: ${SITE}/tools/${t.slug}/alternatives`);
    }
    lines.push('');
    return lines.join('\n');
}
