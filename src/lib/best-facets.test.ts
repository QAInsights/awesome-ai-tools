import { describe, expect, test } from 'bun:test';
import { comparisonCounts, facetLastmod, facetScore, formatRefreshMonth, rankFacetTools, refreshMonth, type BestFacet, type FacetTool } from './best-facets.js';
import { bestPageMarkdown, buildBestPages, getBestFacets, getBestFreePick, getBestPages } from './best';
import { getIndexingDecisions } from './indexing';
import type { Tool } from './tools';

const FACET: BestFacet = {
    slug: 'test',
    title: 'Best Test Tools',
    short: 'Test',
    keyword: 'test tools',
    intro: 'Intro.',
    criteria: 'Criteria.',
    include: { pricing: ['free'], categories: ['Terminal & CLI Agents'], patterns: ['JetBrains'] },
};

function tool(slug: string, enriched: FacetTool['enriched'], category = 'AI-Native IDEs & Editors'): FacetTool {
    return { slug, name: slug, category, enriched };
}

describe('facetScore', () => {
    test('distinguishes Android development from running on Android devices', () => {
        const android = getBestFacets().find(facet => facet.slug === 'ai-coding-tools-for-android')!;
        expect(facetScore(android, tool('agent', { description: 'Runs on legacy Android devices.' }))).toBe(0);
        expect(facetScore(android, tool('ide', { description: 'Supports Android development.' }))).toBeGreaterThan(0);
        expect(facetScore(android, tool('qa', { description: 'Android automation on physical devices.' }))).toBeGreaterThan(0);
    });

    test('weights where a match appears', () => {
        expect(facetScore(FACET, tool('a', { pricing: 'Free' }))).toBe(2);
        expect(facetScore(FACET, tool('b', {}, '⌨️ Terminal & CLI Agents'))).toBe(4);
        expect(facetScore(FACET, tool('c', { tags: ['jetbrains'] }))).toBe(3);
        expect(facetScore(FACET, tool('d', { description: 'Works in JetBrains.', keyFeatures: ['JetBrains plugin'] }))).toBe(4);
        expect(facetScore(FACET, tool('e', { description: 'Nothing relevant.', pricing: 'paid' }))).toBe(0);
    });

    test('matches hand-picked slugs and honors excludeSlugs', () => {
        const picks: BestFacet = { ...FACET, include: { slugs: ['gem'] } };
        expect(facetScore(picks, tool('gem', {}))).toBe(4);
        expect(facetScore(picks, tool('other', {}))).toBe(0);

        const companion: BestFacet = { ...FACET, include: { patterns: ['Cursor'], excludeSlugs: ['cursor'] } };
        expect(facetScore(companion, tool('cursor', { name: 'Cursor', description: 'Cursor IDE' }))).toBe(0);
        expect(facetScore(companion, tool('cursor-helper', { description: 'Works with Cursor' }))).toBeGreaterThan(0);
    });
});

describe('rankFacetTools', () => {
    test('drops unenriched and non-matching tools and orders by score, popularity, freshness, input order', () => {
        const tools = [
            tool('unenriched', null, 'Terminal & CLI Agents'),
            tool('miss', { description: 'no match' }),
            tool('low-old', { pricing: 'free', lastUpdated: '2026-01-01' }),
            tool('low-new', { pricing: 'free', lastUpdated: '2026-05-01' }),
            tool('low-popular', { pricing: 'free' }),
            tool('high', { tags: ['JetBrains'], bestFor: 'JetBrains users' }),
            tool('low-new-2', { pricing: 'free', lastUpdated: '2026-05-01' }),
        ];
        const ranked = rankFacetTools(FACET, tools, new Map([['low-popular', 2]]));
        expect(ranked.map(t => t.slug)).toEqual(['high', 'low-popular', 'low-new', 'low-new-2', 'low-old']);
        expect(rankFacetTools(FACET, tools, new Map(), 2)).toHaveLength(2);
    });

    test('counts curated comparisons per tool', () => {
        expect(comparisonCounts([{ a: 'x', b: 'y' }, { a: 'x', b: 'z' }])).toEqual(new Map([['x', 2], ['y', 1], ['z', 1]]));
    });
});

describe('monthly refresh', () => {
    const now = new Date('2026-10-17T12:00:00Z');

    test('stamps the first day of the UTC month', () => {
        expect(refreshMonth(now)).toBe('2026-10-01');
        expect(refreshMonth(new Date('2026-12-31T23:59:59Z'))).toBe('2026-12-01');
        expect(formatRefreshMonth('2026-10-01')).toBe('October 2026');
    });

    test('lastmod is the later of the refresh month and the newest listed review', () => {
        expect(facetLastmod(['2026-08-01', undefined, 'not a date'], now)).toBe('2026-10-01');
        expect(facetLastmod(['2026-08-01', '2026-10-09'], now)).toBe('2026-10-09');
    });
});

describe('best-of pages', () => {
    test('only lists comparisons whose tools are both on the page', () => {
        const mk = (slug: string): Tool => ({
            slug, name: slug, company: 'Acme', category: 'AI-Native IDEs & Editors', categoryClean: 'AI-Native IDEs & Editors',
            categoryShort: 'AI IDEs', notes: '', url: 'https://example.com', enriched: { slug, pricing: 'free' },
        });
        const [page] = buildBestPages([FACET], [mk('a'), mk('b'), { ...mk('c'), enriched: null }], [
            { slug: 'a-vs-b', a: 'a', b: 'b', group: 'g' },
            { slug: 'a-vs-c', a: 'a', b: 'c', group: 'g' },
        ], new Date('2026-10-17T00:00:00Z'));
        expect(page?.tools.map(t => t.slug)).toEqual(['a', 'b']);
        expect(page?.comparisons.map(c => c.slug)).toEqual(['a-vs-b']);
        expect(page?.refreshLabel).toBe('October 2026');
    });

    test('defines at least 10 facets with unique slugs and complete copy', () => {
        const facets = getBestFacets();
        expect(facets.length).toBeGreaterThanOrEqual(10);
        expect(new Set(facets.map(f => f.slug)).size).toBe(facets.length);
        for (const f of facets) {
            expect(f.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
            for (const field of [f.title, f.short, f.keyword, f.intro, f.criteria]) expect(field.trim().length).toBeGreaterThan(0);
            const { pricing = [], categories = [], patterns = [], slugs = [] } = f.include;
            expect(pricing.length + categories.length + patterns.length + slugs.length).toBeGreaterThan(0);
            for (const p of patterns) expect(() => new RegExp(p, 'i')).not.toThrow();
        }
    });

    test('every hand-picked slug is an enriched catalog tool', () => {
        const pages = new Map(getBestPages().map(p => [p.facet.slug, p]));
        for (const f of getBestFacets()) {
            const listed = new Set(pages.get(f.slug)?.tools.map(t => t.slug));
            for (const slug of f.include.slugs ?? []) expect(listed.has(slug)).toBe(true);
        }
    });

    test('every current facet page lists at least 5 qualifying tools and is indexable', () => {
        const decisions = getIndexingDecisions();
        for (const page of getBestPages()) {
            expect(page.tools.length).toBeGreaterThanOrEqual(5);
            expect(decisions.get(`/best/${page.facet.slug}`)).toEqual({ indexable: true, reasons: [] });
        }
        const bySlug = new Map(getBestPages().map(p => [p.facet.slug, new Set(p.tools.map(t => t.slug))]));
        expect(bySlug.get('cursor-companion-tools')?.has('cursor')).toBe(false);
        expect(bySlug.get('claude-code-tools-and-extensions')?.has('claude-code')).toBe(false);
        expect(bySlug.get('ai-coding-tools-for-cpp')?.has('ob-1')).toBe(false);
        expect(bySlug.get('voice-ai-coding-tools')?.has('rork')).toBe(false);
        expect(bySlug.get('ai-coding-tools-for-android')?.has('picoclaw')).toBe(false);
    });

    test('free pick is the first free tool below the top pick', () => {
        const mk = (slug: string, pricing: string): Tool => ({
            slug, name: slug, company: 'Acme', category: 'AI-Native IDEs & Editors', categoryClean: 'AI-Native IDEs & Editors',
            categoryShort: 'AI IDEs', notes: '', url: 'https://example.com', enriched: { slug, pricing, tags: ['JetBrains'] },
        });
        const paidTop = { ...mk('paid', 'paid'), enriched: { slug: 'paid', pricing: 'paid', tags: ['JetBrains'], bestFor: 'JetBrains users' } };
        const [page] = buildBestPages([FACET], [mk('other-paid', 'paid'), mk('oss', 'open-source'), paidTop], []);
        expect(page?.tools.map(t => t.slug)).toEqual(['paid', 'other-paid', 'oss']);
        expect(page && getBestFreePick(page)?.slug).toBe('oss');
        const [allFree] = buildBestPages([FACET], [mk('free', 'free')], []);
        expect(allFree && getBestFreePick(allFree)).toBeUndefined();
    });

    test('markdown mirror carries the quick answer, table and tool links', () => {
        const page = getBestPages()[0];
        if (!page) throw new Error('no best-of pages');
        const md = bestPageMarkdown(page);
        expect(md).toStartWith(`# ${page.facet.title} (${page.refreshLabel})`);
        expect(md).toContain('## Quick answer');
        expect(md).toContain('| # | Tool | Company | Pricing | Best for |');
        for (const t of page.tools) expect(md).toContain(`https://ai.dosa.dev/tools/${t.slug}`);
    });
});
