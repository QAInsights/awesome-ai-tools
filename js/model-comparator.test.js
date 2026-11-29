import { describe, expect, test } from 'bun:test';
import {
    buildComparisonMarkdown,
    catalogSourceNote,
    compareModels,
    estimateMonthlyModelCost,
    formatContextTokens,
    formatModelChipBadge,
    formatUsd,
    groupModelsByProvider,
    pickDefaultModelIds,
    pickDiverseModels,
    resolveProviderModelSelection,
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

    test('applies long-context pricing tiers above threshold and enforces separate inputLimit', () => {
        const astra = {
            id: 'gpt-6.2-astra',
            name: 'GPT-6.2 Astra',
            provider: 'OpenAI',
            context: 1_050_000,
            inputLimit: 922_000,
            outputLimit: 128_000,
            cost: {
                input: 8, output: 40, cacheRead: 0.4,
                tiers: [{ minInputTokens: 272_000, input: 16, output: 60, cacheRead: 0.8 }],
            },
        };
        const atThreshold = estimateMonthlyModelCost(astra, { requestsPerDay: 100, inputTokens: 272_000, outputTokens: 1_000, cacheHitPercent: 0 });
        expect(atThreshold.totalMonthly).toBeCloseTo(6_648, 2);

        const aboveThreshold = estimateMonthlyModelCost(astra, { requestsPerDay: 100, inputTokens: 300_000, outputTokens: 1_000, cacheHitPercent: 0 });
        expect(aboveThreshold.totalMonthly).toBeCloseTo(14_580, 2);

        const aboveCached = estimateMonthlyModelCost(astra, { requestsPerDay: 100, inputTokens: 300_000, outputTokens: 1_000, cacheHitPercent: 50 });
        // 3000 * 0.3M = 900M input (450M * $16 = $7200, 450M * $0.8 = $360) + 3M * $60 = $180 => $7740
        expect(aboveCached.totalMonthly).toBeCloseTo(7_740, 2);

        const gemini = { id: 'gemini-4-neon', name: 'Gemini 4 Neon', provider: 'Google', context: 1_048_576, outputLimit: 65_536, cost: { input: 3, output: 15, cacheRead: 0.15 } };
        const rows = compareModels([astra, gemini], { requestsPerDay: 10, inputTokens: 950_000, outputTokens: 1_000, cacheHitPercent: 0 });
        expect(rows[0].compatible).toBe(false);
        expect(rows[0].exceedsInput).toBe(true);
        expect(rows[0].exceedsContext).toBe(false);
        expect(rows[0].incompatibilityReason).toContain('922K max input');
        expect(rows[1].compatible).toBe(true);
    });

    test('groups models by provider newest-first and formats Apple-style chip badges', () => {
        const grouped = groupModelsByProvider([
            { id: 'old-gpt', name: 'GPT-4o', provider: 'OpenAI', releaseDate: '2024-05-13' },
            { id: 'new-gpt', name: 'GPT-6.2 Astra', provider: 'OpenAI', releaseDate: '2026-11-17' },
            { id: 'claude', name: 'Claude Fable 5.2', provider: 'Anthropic', releaseDate: '2026-11-09' },
        ]);
        expect(grouped.map(g => g.provider)).toEqual(['Anthropic', 'OpenAI']);
        expect(grouped[1].models.map(m => m.id)).toEqual(['new-gpt', 'old-gpt']);

        expect(formatModelChipBadge({ name: 'Claude Fable 5.2', provider: 'Anthropic' })).toEqual({ code: 'F5.2', sub: 'CLAUDE' });
        expect(formatModelChipBadge({ name: 'GPT-6.2 Astra', provider: 'OpenAI' })).toEqual({ code: '6.2', sub: 'ASTRA' });
        expect(formatModelChipBadge({ name: 'Gemini 4 Neon', provider: 'Google' })).toEqual({ code: 'G4', sub: 'NEON' });
        expect(formatModelChipBadge({ name: 'DeepSeek V4 Pro', provider: 'DeepSeek' })).toEqual({ code: 'V4', sub: 'PRO' });
        expect(formatModelChipBadge({ name: 'Grok 4.7', provider: 'xAI' })).toEqual({ code: '4.7', sub: 'GROK' });
    });

    test('preserves explicitly empty optional slots while required slots fall back to a model', () => {
        const grouped = groupModelsByProvider(MODELS);
        const emptyOptional = resolveProviderModelSelection({ provider: 'Google', modelId: '' }, grouped, { allowEmpty: true });
        expect(emptyOptional.provider).toBe('Google');
        expect(emptyOptional.models.map(m => m.id)).toEqual(['gemini-2.5-pro']);
        expect(emptyOptional.model).toBeNull();

        const required = resolveProviderModelSelection({ provider: 'Google', modelId: '' }, grouped);
        expect(required.model?.id).toBe('gemini-2.5-pro');

        const missingProvider = resolveProviderModelSelection({ provider: 'Missing', modelId: 'unknown' }, grouped, { allowEmpty: true });
        expect(missingProvider.provider).toBe('Anthropic');
        expect(missingProvider.model?.id).toBe('claude-sonnet-4-5');
    });

    test('labels live and fallback model catalogs accurately', () => {
        expect(catalogSourceNote(162, 'models.dev')).toBe('162 live models (models.dev)');
        expect(catalogSourceNote(15, 'fallback')).toBe('15 fallback models');
    });

    test('formats Markdown table and helper labels', () => {
        const md = buildComparisonMarkdown(compareModels(MODELS));
        expect(md).toContain('| Claude Sonnet 4.5 | Anthropic |');
        expect(md).toContain('1M');
        expect(formatContextTokens(200_000)).toBe('200K');
        expect(formatUsd(0.0025)).toBe('$0.0025');
    });
});
