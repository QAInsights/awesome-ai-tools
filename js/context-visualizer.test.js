import { describe, expect, test } from 'bun:test';
import { analyzeContextUsage, estimateSegmentTokens, SAMPLE_CONTEXT_SEGMENTS } from './context-visualizer.js';

describe('context-visualizer', () => {
    const models = [
        { id: 'small', name: 'Small 32K', provider: 'Test', context: 32_000, cost: { input: 1, output: 2 } },
        { id: 'large', name: 'Large 200K', provider: 'Test', context: 200_000, cost: { input: 3, output: 15 } },
    ];

    test('estimates code tokens more densely than prose', () => {
        const sample = 'const x = 1234567890; return x * 2;';
        expect(estimateSegmentTokens(sample, true)).toBeGreaterThanOrEqual(estimateSegmentTokens(sample, false));
        expect(estimateSegmentTokens('')).toBe(0);
    });

    test('flags overflow when input + reserved output exceeds model context', () => {
        const analysis = analyzeContextUsage(
            { systemTokens: 2_000, codeTokens: 30_000, historyTokens: 4_000, reservedOutputTokens: 4_000 },
            models,
        );
        expect(analysis.totals.totalUsed).toBe(40_000);
        expect(analysis.results[0].overflow).toBe(true);
        expect(analysis.results[0].status).toBe('overflow');
        expect(analysis.results[0].remaining).toBe(-8_000);

        expect(analysis.results[1].overflow).toBe(false);
        expect(analysis.results[1].status).toBe('healthy');
        expect(analysis.results[1].pct).toBeCloseTo(20, 1);
    });

    test('flags outputOverflow separately when reserved output exceeds outputLimit but total fits context', () => {
        const opus = { id: 'claude-opus-4-5', name: 'Claude Opus 4.5', provider: 'Anthropic', context: 200_000, outputLimit: 64_000, cost: { input: 5, output: 25 } };
        const analysis = analyzeContextUsage(
            { systemTokens: 0, codeTokens: 0, historyTokens: 0, reservedOutputTokens: 65_536 },
            [opus],
        );
        expect(analysis.results[0].overflow).toBe(false);
        expect(analysis.results[0].outputOverflow).toBe(true);
        expect(analysis.results[0].status).toBe('output_overflow');
        expect(analysis.results[0].remaining).toBe(134_464);
    });

    test('applies long-context pricing tiers and flags inputOverflow above inputLimit', () => {
        const astra = {
            id: 'gpt-6.2-astra',
            name: 'GPT-6.2 Astra',
            provider: 'OpenAI',
            context: 1_050_000,
            inputLimit: 922_000,
            outputLimit: 128_000,
            cost: { input: 8, output: 40, tiers: [{ minInputTokens: 272_000, input: 16, output: 60 }] },
        };
        const shortTurn = analyzeContextUsage({ systemTokens: 272_000, codeTokens: 0, historyTokens: 0, reservedOutputTokens: 1_000 }, [astra]);
        expect(shortTurn.results[0].turnCost).toBeCloseTo(2.216, 4);

        const longTurn = analyzeContextUsage({ systemTokens: 300_000, codeTokens: 0, historyTokens: 0, reservedOutputTokens: 1_000 }, [astra]);
        expect(longTurn.results[0].turnCost).toBeCloseTo(4.86, 4);

        const oversizedInput = analyzeContextUsage({ systemTokens: 950_000, codeTokens: 0, historyTokens: 0, reservedOutputTokens: 1_000 }, [astra]);
        expect(oversizedInput.results[0].overflow).toBe(false);
        expect(oversizedInput.results[0].inputOverflow).toBe(true);
        expect(oversizedInput.results[0].status).toBe('input_overflow');
    });

    test('provides non-empty sample segments', () => {
        expect(estimateSegmentTokens(SAMPLE_CONTEXT_SEGMENTS.code, true)).toBeGreaterThan(200);
    });
});
