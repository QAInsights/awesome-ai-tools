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

    test('provides non-empty sample segments', () => {
        expect(estimateSegmentTokens(SAMPLE_CONTEXT_SEGMENTS.code, true)).toBeGreaterThan(200);
    });
});
