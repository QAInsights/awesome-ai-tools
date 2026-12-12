import { describe, expect, test } from 'bun:test';
import { EVENTS, YEAR } from './data';
import { eventsOnDay } from './nav';
import { tableMonths } from './tabletop';

describe('Table top sheets', () => {
    test('numbers each day after the cover, including leap day', () => {
        const months = tableMonths(2028, []);
        const pages = months.flatMap(({ days }) => days);
        expect(pages.map(({ page }) => page)).toEqual(Array.from({ length: 366 }, (_, i) => i + 1));
        expect(months[2]!.first).toMatchObject({ iso: '2028-03-01', page: 61 });
        expect(pages[59]).toMatchObject({ iso: '2028-02-29', entries: [], startsEvent: false });
    });

    test('matches the day view on every date, including quiet days and anniversaries', () => {
        for (const { days } of tableMonths(YEAR, EVENTS)) {
            for (const { iso, entries, startsEvent } of days) {
                const { running, history } = eventsOnDay(EVENTS, iso);
                expect(entries.map(e => e.id)).toEqual([...running, ...history].map(e => e.id));
                expect(startsEvent).toBe(running.some(e => e.date === iso));
            }
        }
    });

    test('shows a continuing event beside history but skips it for next event', () => {
        const conference = { ...EVENTS[0]!, date: '2027-01-31', end_date: '2027-02-01', confidence: 'confirmed' as const };
        const history = { ...EVENTS[0]!, date: '2024-02-01', confidence: 'historical' as const };
        const months = tableMonths(2027, [conference, history]);
        expect(months[0]!.days.at(-1)!.startsEvent).toBe(true);
        expect(months[1]!.first).toMatchObject({ entries: [conference, history], startsEvent: false });
        expect(months[1]!.days[1]!.entries).toEqual([]);
    });
});
