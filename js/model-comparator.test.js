import { describe, expect, test } from 'bun:test';
import {
    buildComparisonMarkdown,
    compareModels,
    estimateMonthlyModelCost,
    formatContextTokens,
    formatUsd,
    pickDefaultModelIds,
    pickDiverseModels,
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

    test('picks distinct providers before duplicating a provider and favors newest releases', () => {
        const multi = [
            ...MODELS,
            { id: 'claude-opus-4-5', name: 'Claude Opus 4.5', provider: 'Anthropic', context: 200_000, outputLimit: 64_000, cost: { input: 5, output: 25, cacheRead: 0.5 } },
            { id: 'deepseek-r1', name: 'DeepSeek R1', provider: 'DeepSeek', context: 128_000, outputLimit: 32_000, cost: { input: 0.55, output: 2.19, cacheRead: 0.14 } },
        ];
        expect(pickDefaultModelIds(multi, 3)).toEqual(['claude-sonnet-4-5', 'gemini-2.5-pro', 'deepseek-r1']);
        expect(pickDiverseModels(multi, 3).map(m => m.provider)).toEqual(['Anthropic', 'Google', 'DeepSeek']);

        const alphabetical = [
            { id: 'old-alpha', name: 'Alpha Old', provider: 'Anthropic', releaseDate: '2024-03-01', context: 200_000, outputLimit: 8_192, cost: { input: 1, output: 5 } },
            { id: 'claude-fable-5-2', name: 'Claude Fable 5.2', provider: 'Anthropic', releaseDate: '2026-11-09', context: 1_000_000, outputLimit: 128_000, cost: { input: 8, output: 40 } },
            { id: 'other-old', name: 'Aya Old', provider: 'CustomLab', releaseDate: '2024-10-01', context: 128_000, outputLimit: 4_096, cost: { input: 0.5, output: 1.5 } },
            { id: 'other-new', name: 'Zeta New', provider: 'CustomLab', releaseDate: '2026-11-15', context: 512_000, outputLimit: 64_000, cost: { input: 1, output: 3 } },
        ];
        expect(pickDiverseModels(alphabetical, 2).map(m => m.id)).toEqual(['claude-fable-5-2', 'other-new']);
    });

    test('excludes models exceeding output or context limits from lowest-cost winner', () => {
        const cheapCapped = {
            id: 'gpt-4o',
            name: 'GPT-4o',
            provider: 'OpenAI',
            context: 128_000,
            outputLimit: 16_384,
            cost: { input: 2.5, output: 10, cacheRead: 1.25 },
        };
        const rows = compareModels([cheapCapped, MODELS[0], MODELS[1]], {
            requestsPerDay: 100,
            inputTokens: 4_000,
            outputTokens: 20_000,
            cacheHitPercent: 30,
        });
        expect(rows[0].compatible).toBe(false);
        expect(rows[0].exceedsOutput).toBe(true);
        expect(rows[0].isCheapest).toBe(false);
        expect(rows[2].isCheapest).toBe(true);
    });

    test('formats Markdown table and helper labels', () => {
        const md = buildComparisonMarkdown(compareModels(MODELS));
        expect(md).toContain('| Claude Sonnet 4.5 | Anthropic |');
        expect(md).toContain('1M');
        expect(formatContextTokens(200_000)).toBe('200K');
        expect(formatUsd(0.0025)).toBe('$0.0025');
    });
});
