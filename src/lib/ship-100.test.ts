import { describe, expect, it } from 'bun:test';
import slugsJson from '../../data/slugs.json';
import data from '../data/ship-100.json';
import { SHIP_SCORE_FORMULA, ship100ItemListJsonLd, ship100Markdown } from './ship-100';

describe('Ship 100 ranking data', () => {
    it('contains contiguous ranks from 1 through 50', () => {
        expect(data.entries.map(entry => entry.rank)).toEqual(Array.from({ length: 50 }, (_, index) => index + 1));
    });

    it('keeps scores in non-increasing order', () => {
        for (let index = 1; index < data.entries.length; index++) {
            const previous = data.entries[index - 1];
            const current = data.entries[index];
            if (!previous || !current) throw new Error('Expected a complete Ship 100 ranking');
            expect(previous.score).toBeGreaterThanOrEqual(current.score);
        }
    });

    it('uses slugs from the current catalog', () => {
        const catalogSlugs = new Set(slugsJson.map(tool => tool.slug));
        for (const entry of data.entries) expect(catalogSlugs.has(entry.slug)).toBe(true);
    });

    it('matches each score to the published formula within 0.6', () => {
        for (const entry of data.entries) {
            const evidenceFactor = entry.sources >= 3 ? 1 : entry.sources === 2 ? 0.95 : 0.9;
            const expected = (0.5 * entry.reach + 0.3 * entry.commitment + 0.2 * entry.momentum) * evidenceFactor;
            expect(Math.abs(entry.score - expected)).toBeLessThanOrEqual(0.6);
        }
    });

    it('includes rank one and the formula in both Markdown mirrors', () => {
        for (const tier of [10, 50] as const) {
            const markdown = ship100Markdown(tier);
            expect(markdown).toContain(SHIP_SCORE_FORMULA);
            expect(markdown).toContain('| 1 | [Claude Code](https://ai.dosa.dev/tools/claude-code) | Anthropic | 92.9 |');
        }
    });

    it('lists the ranked tools in ItemList JSON-LD', () => {
        const itemList = JSON.parse(ship100ItemListJsonLd(10));
        expect(itemList['@type']).toBe('ItemList');
        expect(itemList.itemListElement).toHaveLength(10);
        expect(itemList.itemListElement[0]).toEqual({
            '@type': 'ListItem',
            position: 1,
            name: 'Claude Code',
            url: 'https://ai.dosa.dev/tools/claude-code',
        });
    });
});
