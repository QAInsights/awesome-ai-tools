/**
 * Alternatives page helpers - switch guidance, SEO metadata, and
 * blog cross-links for /tools/[slug]/alternatives. Copy is derived strictly
 * from enriched data (bestFor / notIdealFor), never invented.
 */

import { humanizePricing, truncate } from './compare';
import { priceSummary, type PriceSummary } from './folio';
import { isOpenSource } from './tool-faqs';
import type { Tool } from './tools';

const MAX_TITLE = 65;
const MAX_DESCRIPTION = 155;

function nameOf(tool: Tool): string {
    return tool.enriched?.name?.trim() || tool.name;
}

function lowerFirst(text: string): string {
    return text.charAt(0).toLowerCase() + text.slice(1);
}

function stripPeriod(text: string): string {
    return text.replace(/[.\s]+$/, '');
}

/** "Why switch" line for one alternative, from its bestFor. Empty when not enriched. */
export function whySwitch(alt: Tool, max = 160): string {
    const bestFor = alt.enriched?.bestFor?.trim();
    return bestFor ? truncate(bestFor, max) : '';
}

function hasStartingPrice(detail: string, { entry, paid }: PriceSummary): boolean {
    if (!entry) return false;
    const comparablePlans = paid.length > 1 && paid.every(plan => plan.unit === entry.unit);
    return detail.split(/[.;,]\s+/).some(clause => {
        const amount = clause.match(/\$\d+(?:,\d{3})*(?:\.\d+)?/);
        if (amount?.[0] !== entry.price) return false;
        const beforePrice = clause.slice(0, amount.index);
        if (/\b(?:enterprise|support|upper[- ]tier|up to|add[- ]ons?|overages?|previously|formerly)\b/i.test(beforePrice)) return false;
        return comparablePlans
            || /(?:^\s*|\b(?:pricing|plans?|tiers?|subscriptions?)\s+(?:(?:is|are|available)\s+)*)(?:starts? at|starting at|starting from|from)\s*$/i.test(beforePrice);
    });
}

export function alternativePriceLabel(tool: Tool): string | undefined {
    const pricing = tool.enriched?.pricing?.trim();
    const model = pricing?.toLowerCase();
    const detail = tool.enriched?.pricingDetail?.trim();
    const fallback = pricing && model !== 'unknown' ? humanizePricing(pricing) : undefined;
    if (!detail) return fallback;
    if (model === 'open-source' || model === 'open_source' || model === 'oss') {
        return /\b(?:free to use|free and open[- ]source|free, open[- ]source)\b/i.test(detail)
            ? 'Free · OSS'
            : fallback;
    }
    if (model === 'free') return isOpenSource(tool.enriched) ? 'Free · OSS' : fallback;

    const summary = priceSummary(pricing, detail);
    const { entry } = summary;
    const hasUncapturedQualifier = /\/(?:mo(?:nth)?|yr|year)\s+per\s+(?:user|seat|developer|member)\b/i.test(detail)
        || (/\b(?:annual(?:ly)?|yearly|per year)\b/i.test(detail) && !entry?.unit.includes('/yr'));
    if (entry?.unit && !hasUncapturedQualifier && hasStartingPrice(detail, summary)) {
        const label = `From ${entry.price}${entry.unit}`;
        if (label.length <= 25) return label;
    }
    return fallback;
}

export function bestAlternativeAnswer(subject: Tool, pick?: Tool): string | undefined {
    if (!pick) return;
    const price = alternativePriceLabel(pick);
    const bestFor = whySwitch(pick, 110);
    if (!price || !bestFor) return;
    const trimmedFit = stripPeriod(bestFor);
    const fit = /^[A-Z][A-Z0-9]/.test(trimmedFit) ? trimmedFit : lowerFirst(trimmedFit);
    if (!fit) return;
    return `Best ${nameOf(subject)} alternative: ${nameOf(pick)}, ${price}, for ${fit}${fit.endsWith('…') ? '' : '.'}`;
}

/** Why people look past the subject tool, from its notIdealFor. Empty when not enriched. */
export function switchReason(tool: Tool, max = 200): string {
    const notIdealFor = tool.enriched?.notIdealFor?.trim();
    return notIdealFor ? `${nameOf(tool)} is not ideal for ${lowerFirst(stripPeriod(truncate(notIdealFor, max)))}.` : '';
}

export function getSwitchGuidance(tool: Tool, topPicks: Tool[]) {
    const limitation = switchReason(tool);
    const picks = topPicks.flatMap(pick => {
        const bestFor = pick.enriched?.bestFor?.trim();
        return bestFor ? [{ slug: pick.slug, name: nameOf(pick), bestFor }] : [];
    });
    return limitation || picks.length ? { limitation, picks } : null;
}

export function openSourceLabel(tool: Tool): 'Yes' | 'No' {
    return isOpenSource(tool.enriched) || /\bopen[- ]source\b/i.test(tool.notes) ? 'Yes' : 'No';
}

/** Title/description targeting "best {X} alternative" and "{X} alternatives" queries. */
export function buildAlternativesSeo(tool: Tool, alternatives: Tool[], year = new Date().getUTCFullYear()): { title: string; description: string } {
    const name = nameOf(tool);
    const count = alternatives.length;
    const title = [
        `Best ${name} Alternatives (${year}): ${count} Tools Compared`,
        `Best ${name} Alternatives (${year}): Top ${Math.min(count, 5)}`,
        `Best ${name} Alternatives (${year})`,
    ].find(candidate => candidate.length <= MAX_TITLE) ?? `${name} Alternatives (${year})`;

    const names = alternatives.slice(0, 3).map(nameOf);
    const tail = ` by pricing, open source, and best fit.`;
    let description = '';
    while (names.length) {
        const more = count - names.length;
        const list = more > 0 ? `${names.join(', ')} and ${more} more` : names.join(', ');
        description = `Looking for the best ${name} alternative? Compare ${list}${tail}`;
        if (description.length <= MAX_DESCRIPTION) break;
        names.pop();
        description = '';
    }
    if (!description) description = truncate(`Looking for the best ${name} alternative? Compare ${count} ${tool.categoryShort} tools${tail}`, MAX_DESCRIPTION);
    return { title, description };
}

export interface BlogPostRef {
    id: string;
    body?: string;
    data: { title: string; pubDate: Date; tags?: string[] };
}

/**
 * Blog posts that link to /tools/{slug} (or its sub-pages), evergreen posts
 * before news, then by number of links and recency.
 */
export function blogPostsLinkingTo<T extends BlogPostRef>(posts: T[], slug: string, limit = 3): T[] {
    const pattern = new RegExp(`/tools/${slug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z0-9-])`, 'g');
    return posts
        .map(post => ({ post, links: (post.body ?? '').match(pattern)?.length ?? 0, news: (post.data.tags ?? []).includes('news') }))
        .filter(entry => entry.links > 0)
        .sort((a, b) => Number(a.news) - Number(b.news) || b.links - a.links || b.post.data.pubDate.getTime() - a.post.data.pubDate.getTime())
        .slice(0, limit)
        .map(entry => entry.post);
}
