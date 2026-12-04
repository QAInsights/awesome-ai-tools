import { describe, expect, test } from 'bun:test';
import { buildPicks, parseRows, proposalMarkdown, proposePairs, QUERY, samePickSignal } from './propose-pairs';
import type { Tool } from '../src/lib/tools';

const DATE = '2026-12-04';
const CATEGORY = 'Terminal & CLI Agents';

function tool(slug: string, enriched: Partial<NonNullable<Tool['enriched']>> = {}, category = CATEGORY): Tool {
    return {
        slug,
        name: slug,
        company: 'Fixture',
        url: 'https://example.com',
        notes: '',
        category,
        categoryClean: category,
        categoryShort: category,
        enriched: {
            slug, description: 'Description', keyFeatures: ['Feature'], bestFor: 'Use case',
            verdict: 'Verdict', pricing: 'free', lastUpdated: DATE, ...enriched,
        },
    };
}

describe('PostHog alternatives picks', () => {
    test('counts only tool detail pages as destinations', () => {
        const pattern = QUERY.match(/extract\(properties\.\$pathname, '([^']+)'\) AS dst/)?.[1];
        expect(pattern).toBeDefined();
        expect(QUERY).toContain("dst != ''");
        const destination = new RegExp(pattern!);
        for (const path of ['/tools/alpha', '/tools/alpha/']) {
            expect(destination.exec(path)?.[1]).toBe('alpha');
        }
        for (const path of ['/tools', '/tools/alpha/alternatives', '/tools/alpha/pricing']) {
            expect(destination.test(path)).toBe(false);
        }
    });

    test('keeps directional counts and filters self, invalid slugs, and below-threshold rows', () => {
        const snapshot = buildPicks(parseRows([
            ['beta', 'alpha', 8], ['alpha', 'beta', 11], ['alpha', 'gamma', '5'],
            ['alpha', 'beta', 9], ['alpha', 'delta', 4], ['alpha', 'alpha', 100], ['<bad>', 'beta', 12],
        ]), DATE);
        expect(snapshot).toEqual({
            generatedAt: DATE,
            source: 'PostHog, last 60 days: sessions that landed on /tools/{source}/alternatives and then viewed /tools/{destination}; only pairs with at least 5 sessions.',
            picks: { alpha: { beta: 11, gamma: 5 }, beta: { alpha: 8 } },
        });
    });

    test('ignores timestamp and ordering when deciding whether signal changed', () => {
        const a = buildPicks(parseRows([['alpha', 'beta', 11], ['alpha', 'gamma', 5]]), DATE);
        expect(samePickSignal(a, { ...a, generatedAt: '2026-12-11', picks: { alpha: { gamma: 5, beta: 11 } } })).toBe(true);
        expect(samePickSignal(a, { ...a, picks: { alpha: { beta: 12, gamma: 5 } } })).toBe(false);
        expect(samePickSignal(a, { ...a, picks: { alpha: { beta: 11, delta: 5 } } })).toBe(false);
    });

    test('distinguishes an empty report from a malformed response', () => {
        expect(buildPicks(parseRows([]), DATE).picks).toEqual({});
        expect(() => parseRows(undefined)).toThrow('Expected a PostHog results array');
        expect(() => parseRows([['alpha', 'beta']])).toThrow('Expected a [src, dst, sessions]');
        expect(() => parseRows([['alpha', 'beta', true]])).toThrow('Unexpected types');
    });
});

describe('comparison proposals', () => {
    test('uses one canonical pair with the strongest direction and applies existing generator eligibility', () => {
        const rows = parseRows([
            ['gamma', 'alpha', 12], ['alpha', 'gamma', 8], ['beta', 'alpha', 15],
            ['alpha', 'inactive', 15], ['alpha', 'incomplete', 15], ['alpha', 'other-category', 15],
            ['alpha', 'reserved-tool', 15], ['alpha', 'reserved-pair', 15],
            ['alpha', 'missing', 15], ['alpha', 'alpha', 15],
        ]);
        const tools = [
            tool('alpha'), tool('beta'), tool('gamma'), tool('inactive', { status: 'discontinued' }),
            tool('incomplete', { bestFor: '' }), tool('other-category', {}, 'AI IDEs'),
            tool('reserved-tool'), tool('reserved-pair'),
        ];
        const existing = [{ slug: 'alpha-vs-beta', a: 'alpha', b: 'beta', group: 'Terminal tools' }];
        const redirects = new Set(['/tools/reserved-tool', '/compare/reserved-pair-vs-alpha']);
        const proposals = proposePairs(rows, tools, existing, redirects);
        expect(proposals).toEqual([{
            comparison: { slug: 'alpha-vs-gamma', a: 'alpha', b: 'gamma', group: 'Terminal tools' },
            evidence: { src: 'gamma', dst: 'alpha', sessions: 12 },
        }]);
        expect(proposalMarkdown(proposals)).toContain('- [ ] **alpha vs gamma** — 12 sessions (gamma → alpha); canonical: `alpha-vs-gamma`.');
        expect(proposalMarkdown(proposals)).toContain('`{ "slug": "alpha-vs-gamma", "a": "alpha", "b": "gamma", "group": "Terminal tools" },`');
    });

    test('reports no proposals when there is no eligible observed pair', () => {
        const proposals = proposePairs([], [tool('alpha'), tool('beta')], [], new Set());
        expect(proposals).toEqual([]);
        expect(proposalMarkdown(proposals)).toContain('No eligible new pairs this week.');
    });
});
