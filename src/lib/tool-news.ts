import { matchNewsTools } from './news-tools';
import { maxLastUpdated } from './tools';

export interface NewsPostLike {
    id: string;
    body?: string;
    data: {
        title: string;
        description?: string;
        pubDate: Date | string;
        tags?: string[];
        tools?: string[];
        draft?: boolean;
    };
}

export interface ToolNewsMention {
    id: string;
    title: string;
    description: string;
    pubDate: string;
    href: string;
}

interface CatalogToolLike {
    slug: string;
    name: string;
}

let cachedKey = '';
let cachedIndex: Map<string, ToolNewsMention[]> | null = null;

function cacheKeyFor(posts: readonly NewsPostLike[], catalog: readonly CatalogToolLike[]): string {
    return `${posts.length}:${catalog.length}:${posts.map(p => `${p.id}:${p.data.title}:${toIsoDate(p.data.pubDate)}:${(p.body ?? '').length}:${(p.data.tools ?? []).join(',')}`).join('|')}`;
}

function toIsoDate(value: Date | string): string {
    if (value instanceof Date) {
        return Number.isNaN(value.getTime()) ? '' : value.toISOString().slice(0, 10);
    }
    const raw = String(value ?? '').trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
    const parsed = Date.parse(raw);
    return Number.isNaN(parsed) ? '' : new Date(parsed).toISOString().slice(0, 10);
}

export function isNewsBriefPost(post: NewsPostLike): boolean {
    if (post.data.draft) return false;
    return post.id.startsWith('today-in-ai-') || Boolean(post.data.tags?.includes('today-in-ai'));
}

/**
 * Builds a slug -> ToolNewsMention[] index across all published `today-in-ai-*` posts,
 * sorted newest-first. Reuses `matchNewsTools` for consistent precision matching.
 */
export function buildToolNewsIndex(
    posts: readonly NewsPostLike[],
    catalog: readonly CatalogToolLike[],
): Map<string, ToolNewsMention[]> {
    const bySlug = new Map<string, ToolNewsMention[]>();
    const catalogList = [...catalog];

    for (const post of posts) {
        if (!isNewsBriefPost(post)) continue;
        const pubDate = toIsoDate(post.data.pubDate);
        const mentioned = matchNewsTools(post.body ?? '', catalogList, post.data.tools, Infinity);
        if (!mentioned.length) continue;

        const mention: ToolNewsMention = {
            id: post.id,
            title: post.data.title,
            description: post.data.description ?? '',
            pubDate,
            href: `/blog/${post.id}`,
        };

        for (const tool of mentioned) {
            const list = bySlug.get(tool.slug) ?? [];
            list.push(mention);
            bySlug.set(tool.slug, list);
        }
    }

    for (const list of bySlug.values()) {
        list.sort((a, b) => b.pubDate.localeCompare(a.pubDate) || a.id.localeCompare(b.id));
    }
    return bySlug;
}

/** Returns up to `limit` newest `today-in-ai-*` mentions for a tool slug, caching across pages. */
export function getNewsMentionsForTool(
    slug: string,
    posts: readonly NewsPostLike[],
    catalog: readonly CatalogToolLike[],
    limit = 4,
): ToolNewsMention[] {
    const key = cacheKeyFor(posts, catalog);
    if (!cachedIndex || cachedKey !== key) {
        cachedIndex = buildToolNewsIndex(posts, catalog);
        cachedKey = key;
    }
    return (cachedIndex.get(slug) ?? []).slice(0, Math.max(0, limit));
}

/** Returns the freshest ISO date across an optional enrichment stamp and recent news mentions. */
export function latestFreshnessDate(
    enrichedLastUpdated: string | undefined,
    mentions: readonly ToolNewsMention[],
): string | undefined {
    return maxLastUpdated([enrichedLastUpdated, ...mentions.map(m => m.pubDate)]) ?? undefined;
}
