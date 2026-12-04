import { describe, expect, test } from 'bun:test';
import {
    DEFAULT_PRICING_PAGE_LIMIT,
    getTopPricingTools,
    hasPricingPage,
    selectPricingTools,
} from './compare';
import { summarizeIndexing } from './indexing';
import { getAllTools, type Tool } from './tools';

function mockTool(slug: string, overrides: Partial<NonNullable<Tool['enriched']>> = {}): Tool {
    return {
        slug,
        name: slug,
        company: 'Acme',
        url: `https://example.com/${slug}`,
        category: 'AI-Native IDEs & Editors',
        categoryShort: 'AI IDEs',
        notes: 'Test tool',
        enriched: {
            slug,
            pricing: 'freemium',
            pricingDetail: 'Free tier with 50 requests/month; Pro $20/month; Team $40/user/month.',
            lastUpdated: '2026-11-28',
            ...overrides,
        },
    };
}

describe('selectPricingTools', () => {
    test('ranks compared tools first, then commercial tiers, then detailed free/OSS tools', () => {
        const compared = mockTool('cursor');
        const commercial = mockTool('paid-tool', { pricing: 'paid' });
        const detailedOss = mockTool('oss-detailed', {
            pricing: 'open-source',
            pricingDetail: 'Free open-source CLI under Apache 2.0; bring your own OpenAI or Anthropic API key.',
        });
        const thinOss = mockTool('oss-thin', {
            pricing: 'open-source',
            pricingDetail: 'Free MIT license',
        });
        const placeholder = mockTool('unknown-tool', {
            pricing: 'unknown',
            pricingDetail: 'N/A',
        });

        const selected = selectPricingTools(
            [thinOss, placeholder, detailedOss, commercial, compared],
            [compared],
            10,
        );

        expect(selected.map(t => t.slug)).toEqual(['cursor', 'paid-tool', 'oss-detailed']);
    });

    test('excludes discontinued and winding-down tools', () => {
        const active = mockTool('active-tool');
        const discontinued = mockTool('firebender', { status: 'discontinued' });
        const windingDown = mockTool('codebuff', { status: 'winding-down' });
        expect(selectPricingTools([discontinued, windingDown, active], [discontinued], 10).map(t => t.slug)).toEqual(['active-tool']);
    });

    test('respects the requested limit', () => {
        const tools = [mockTool('a'), mockTool('b'), mockTool('c')];
        expect(selectPricingTools(tools, [], 2).map(t => t.slug)).toEqual(['a', 'b']);
    });
});

describe('getTopPricingTools (catalog)', () => {
    test('preserves existing pricing pages when new compared tools move up the ranking', () => {
        for (const slug of ['bb', 'waku', 'termy', 'paseo', 'openworker', 'monocode']) {
            expect(hasPricingPage(slug)).toBe(true);
        }
    });

    test('scales to 200+ indexable pricing pages and rejects real tools below the cutoff', () => {
        const pricingTools = getTopPricingTools();
        const pricingSlugs = new Set(pricingTools.map(t => t.slug));
        expect(pricingTools.length).toBeGreaterThanOrEqual(200);
        expect(pricingTools.length).toBeLessThanOrEqual(DEFAULT_PRICING_PAGE_LIMIT);

        const pricingSummary = summarizeIndexing().find(s => s.type === 'pricing');
        expect(pricingSummary?.indexable).toBeGreaterThanOrEqual(200);
        expect(pricingSummary?.noindexed).toEqual([]);

        expect(hasPricingPage(pricingTools[0]!.slug)).toBe(true);
        const excludedRealTool = getAllTools().find(t => !pricingSlugs.has(t.slug));
        expect(excludedRealTool).toBeDefined();
        expect(hasPricingPage(excludedRealTool!.slug)).toBe(false);
    });
});
