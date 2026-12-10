import { describe, expect, test } from 'bun:test';
import { EVENTS, YEAR, buildMonth } from './data';
import { decorLogos } from './decor';

const logoEntities = ['OpenAI', 'Google', 'Anthropic', 'Microsoft', 'Apple', 'NVIDIA'];

describe('decorLogos', () => {
    test('is deterministic for a year and month', () => {
        const view = buildMonth(EVENTS, YEAR, 6);

        expect(decorLogos(view, logoEntities)).toEqual(decorLogos(view, logoEntities));
    });

    test('prefers entities that appear in the month', () => {
        const view = buildMonth(EVENTS, YEAR, 6);
        const monthEntities = new Set(view.entries.map(({ event }) => event.entity));
        const picks = decorLogos(view, logoEntities, 1);

        expect(picks).toHaveLength(1);
        expect(monthEntities.has(picks[0]!.entity)).toBe(true);
    });

    test('uses only empty days, avoids duplicates, and caps picks at four', () => {
        for (let month = 1; month <= 12; month++) {
            const view = buildMonth(EVENTS, YEAR, month);
            const picks = decorLogos(view, [...logoEntities, 'OpenAI', 'Google'], 20);

            expect(picks.length).toBeLessThanOrEqual(4);
            expect(new Set(picks.map(({ day }) => day)).size).toBe(picks.length);
            expect(new Set(picks.map(({ entity }) => entity)).size).toBe(picks.length);
            picks.forEach(({ day, rotate }) => {
                const cell = view.days.find((item) => item.day === day);
                expect(cell?.cards).toHaveLength(0);
                expect(cell?.strips).toHaveLength(0);
                expect(rotate).toBeGreaterThanOrEqual(-14);
                expect(rotate).toBeLessThanOrEqual(14);
            });
        }
    });
});
