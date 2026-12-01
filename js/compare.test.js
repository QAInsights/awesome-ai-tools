import { describe, expect, test } from 'bun:test';
import { compareZapId } from './compare.js';

describe('compare zap IDs', () => {
    test('uses the catalog zap ID when available', () => {
        expect(compareZapId(
            { slug: 'grok-build', company: 'SpaceXSI', name: 'Grok Build' },
            { 'grok-build': 'x-grokbuild' },
        )).toBe('x-grokbuild');
    });

    test('falls back to the enriched company and name formula', () => {
        expect(compareZapId(
            { slug: 'example', company: 'Example Co.', name: 'Tool Name' },
            {},
        )).toBe('exampleco-toolname');
    });
});
