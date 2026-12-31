import { describe, expect, test } from 'bun:test';
import { isOrderStale, localIsoDate, refreshCalendarNextUp, topByZaps } from './home-page.js';

describe('home zap order', () => {
    test('keeps the server order while it matches live counts', () => {
        expect(isOrderStale(['a', 'b'], { a: 3, b: 1, c: 1 })).toBe(false);
    });

    test('detects a swap and a new entrant', () => {
        expect(isOrderStale(['a', 'b'], { a: 1, b: 2 })).toBe(true);
        expect(isOrderStale(['a', 'b'], { a: 3, b: 1, c: 2 })).toBe(true);
    });

    test('ranks by zaps and keeps catalog order on ties', () => {
        const tools = ['One', 'Two', 'Three'].map(name => ({ name, company: 'Co' }));
        const counts = { 'co-three': 5 };
        expect(topByZaps(tools, id => counts[id] ?? 0, 2).map(tool => tool.name)).toEqual(['Three', 'One']);
    });
});

describe('home calendar spotlight', () => {
    const makeList = events => {
        const items = events.map(({ start, end }) => ({
            dataset: { start, end: end ?? start },
            hidden: false,
        }));
        return {
            hidden: false,
            items,
            querySelectorAll: () => items,
        };
    };

    test('formats local dates as YYYY-MM-DD', () => {
        expect(localIsoDate(new Date(2027, 0, 9, 9, 0, 0))).toBe('2027-01-09');
    });

    test('drops ended events, keeps in-progress multi-day events, and promotes the next upcoming entry', () => {
        const list = makeList([
            { start: '2027-01-04', end: '2027-01-08' },
            { start: '2027-01-06', end: '2027-01-10' },
            { start: '2027-01-14', end: '2027-01-14' },
            { start: '2027-01-22', end: '2027-01-22' },
        ]);

        const shown = refreshCalendarNextUp(list, new Date(2027, 0, 9, 9, 0, 0));

        expect(shown).toBe(3);
        expect(list.hidden).toBe(false);
        expect(list.items.map(item => item.hidden)).toEqual([true, false, false, false]);
    });

    test('hides the entire list once all events have ended', () => {
        const list = makeList([
            { start: '2027-01-04', end: '2027-01-08' },
            { start: '2027-12-15', end: '2027-12-18' },
        ]);

        const shown = refreshCalendarNextUp(list, new Date(2027, 11, 20, 12, 0, 0));

        expect(shown).toBe(0);
        expect(list.hidden).toBe(true);
        expect(list.items.every(item => item.hidden)).toBe(true);
    });
});
