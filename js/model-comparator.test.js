import { describe, expect, test } from 'bun:test';
import {
    buildComparisonMarkdown,
    compareModels,
    estimateMonthlyModelCost,
    formatContextTokens,
    formatUsd,
    pickDefaultModelIds,
} from './model-comparator.js';

const MODELS = [
    {
        id: 'claude-sonnet-4-5',
        name: 'Claude Sonnet 4.5',
        provider: 'Anthropic',
        context: 200_000,
        outputLimit: 64_000,
        reasoning: true,
        openWeights: false,
        cost: { input: 3, output: 15, cacheRead: 0.3, cacheWrite: 3.75 },
    },
    {
        id: 'gemini-2.5-pro',
        name: 'Gemini 2.5 Pro',
        provider: 'Google',
        context: 1_000_000,
        outputLimit: 65_536,
        reasoning: true,
        openWeights: false,
        cost: { input: 1.25, output: 10, cacheRead: 0.31, cacheWrite: null },
    },
];

describe('model-comparator', () => {
    test('calculates monthly cost with cache discount accurately', () => {
        const est = estimateMonthlyModelCost(MODELS[0], {
            requestsPerDay: 100,
            inputTokens: 10_000,
            outputTokens: 1_000,
            cacheHitPercent: 50,
        });
        // 3000 req/mo -> 30M input (15M uncached * $3 = $45, 15M cached * $0.30 = $4.50) + 3M output * $15 = $45 => $94.50
        expect(est.monthlyRequests).toBe(3000);
        expect(est.totalMonthly).toBeCloseTo(94.5, 2);
    });

    test('tags cheapest and largest-context winners', () => {
        const rows = compareModels(MODELS, { requestsPerDay: 50, inputTokens: 4000, outputTokens: 1000, cacheHitPercent: 0 });
        expect(rows[0].isCheapest).toBe(false);
        expect(rows[1].isCheapest).toBe(true);
        expect(rows[1].isLargestContext).toBe(true);
    });

    test('picks preferred default IDs and formats Markdown table', () => {
        expect(pickDefaultModelIds(MODELS, 2)).toEqual(['claude-sonnet-4-5', 'gemini-2.5-pro']);
        const md = buildComparisonMarkdown(compareModels(MODELS));
        expect(md).toContain('| Claude Sonnet 4.5 | Anthropic |');
        expect(md).toContain('1M');
        expect(formatContextTokens(200_000)).toBe('200K');
        expect(formatUsd(0.0025)).toBe('$0.0025');
    });
});
