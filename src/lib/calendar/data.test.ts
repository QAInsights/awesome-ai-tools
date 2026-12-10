import { describe, expect, test } from 'bun:test';
import { EVENTS, YEAR, anniversaryDay, buildMonth, formatRange, type CalendarEvent } from './data';

function event(id: string, overrides: Partial<CalendarEvent> = {}): CalendarEvent {
    return {
        id,
        date: '2024-02-15',
        title: id,
        summary: `Summary for ${id}`,
        entity: 'Sample Entity',
        model: null,
        region: 'Global',
        category: 'model-release',
        tier: 'standard',
        source_url: 'https://example.com',
        source_type: 'official-blog',
        confidence: 'historical',
        last_verified: '2026-12-09',
        ...overrides,
    };
}

describe('anniversaryDay', () => {
    test('moves February 29 to February 28 in common years and keeps it in leap years', () => {
        expect(anniversaryDay('2024-02-29', 2027, 2)).toBe(28);
        expect(anniversaryDay('2024-02-29', 2028, 2)).toBe(29);
    });

    test('returns null when the event month does not match', () => {
        expect(anniversaryDay('2024-02-29', 2027, 3)).toBeNull();
    });
});

describe('buildMonth', () => {
    test('builds February 2027 weekdays and week padding', () => {
        const month = buildMonth([], 2027, 2);

        expect(month.days[0]?.weekday).toBe(1);
        expect(month.days).toHaveLength(28);
        expect(month.weeks).toHaveLength(5);
        expect(month.weeks[0]?.[0]).toBeNull();
        expect(month.weeks[0]?.[1]?.day).toBe(1);
    });

    test('places historical events on their anniversary and sorts tier then year', () => {
        const month = buildMonth([
            event('standard-old', { date: '2018-02-10', tier: 'standard' }),
            event('minor', { date: '2025-02-10', tier: 'minor' }),
            event('hero', { date: '1999-02-10', tier: 'hero' }),
            event('standard-new', { date: '2022-02-10', tier: 'standard' }),
            event('other-day', { date: '2024-02-11', tier: 'hero' }),
        ], 2027, 2);

        expect(month.days[9]?.cards.map(({ id }) => id)).toEqual([
            'hero',
            'standard-new',
            'standard-old',
            'minor',
        ]);
        expect(month.days[10]?.cards.map(({ id }) => id)).toEqual(['other-day']);
    });

    test('assigns and reuses strip lanes, clips ranges, and records strips by day', () => {
        const ranges = [
            event('clipped', { date: '2027-01-30', end_date: '2027-02-02', confidence: 'confirmed' }),
            event('first', { date: '2027-02-15', end_date: '2027-02-18', confidence: 'confirmed' }),
            event('overlap', { date: '2027-02-16', end_date: '2027-02-23', confidence: 'announced' }),
            event('later', { date: '2027-02-24', end_date: '2027-02-25', confidence: 'confirmed' }),
        ];
        const month = buildMonth(ranges, 2027, 2);
        const stripById = Object.fromEntries(month.strips.map((strip) => [strip.event.id, strip]));

        expect(stripById.clipped).toMatchObject({ lane: 0, from: 1, to: 2 });
        expect(stripById.first).toMatchObject({ lane: 0, from: 15, to: 18 });
        expect(stripById.overlap).toMatchObject({ lane: 1, from: 16, to: 23 });
        expect(stripById.later).toMatchObject({ lane: 0, from: 24, to: 25 });
        expect(month.days[0]?.strips.map(({ event: item }) => item.id)).toEqual(['clipped']);
        expect(month.days[1]?.strips.map(({ event: item }) => item.id)).toEqual(['clipped']);
        expect(month.days[14]?.strips.map(({ event: item }) => item.id)).toEqual(['first']);
        expect(month.days[15]?.strips.map(({ event: item }) => item.id)).toEqual(['first', 'overlap']);
        expect(month.days[22]?.strips.map(({ event: item }) => item.id)).toEqual(['overlap']);
        expect(month.days[23]?.strips.map(({ event: item }) => item.id)).toEqual(['later']);
        expect(month.days[24]?.strips.map(({ event: item }) => item.id)).toEqual(['later']);
        expect(month.days[25]?.strips).toEqual([]);
        expect(month.entries.map(({ day, event: item }) => [day, item.id])).toEqual([
            [1, 'clipped'],
            [15, 'first'],
            [16, 'overlap'],
            [24, 'later'],
        ]);
    });

    test('excludes undated predictions and expected events', () => {
        const month = buildMonth([
            event('prediction', { date: null, confidence: 'prediction' }),
            event('expected', { date: null, confidence: 'expected' }),
        ], 2027, 2);

        expect(month.entries).toEqual([]);
        expect(month.strips).toEqual([]);
        expect(month.days.every(({ cards, strips }) => cards.length === 0 && strips.length === 0)).toBe(true);
    });

    test('builds every month with an entry count derived from the dataset', () => {
        for (let monthNumber = 1; monthNumber <= 12; monthNumber++) {
            const month = String(monthNumber).padStart(2, '0');
            const start = `${YEAR}-${month}-01`;
            const finalDay = new Date(Date.UTC(YEAR, monthNumber, 0)).getUTCDate();
            const end = `${YEAR}-${month}-${String(finalDay).padStart(2, '0')}`;
            const expected = EVENTS.filter((item) => {
                if (!item.date) return false;
                if (item.confidence === 'historical') return Number(item.date.slice(5, 7)) === monthNumber;
                return item.date <= end && (item.end_date ?? item.date) >= start;
            }).length;

            expect(buildMonth(EVENTS, YEAR, monthNumber).entries.length).toBe(expected);
        }
    });

    test('clips the ICML range to July and August and includes it in both months', () => {
        const july = buildMonth(EVENTS, YEAR, 7);
        const august = buildMonth(EVENTS, YEAR, 8);
        const julyStrip = july.strips.find(({ event: item }) => item.id === 'icml-2027-in-rio-de-janeiro');
        const augustStrip = august.strips.find(({ event: item }) => item.id === 'icml-2027-in-rio-de-janeiro');

        expect(julyStrip).toMatchObject({ from: 31, to: 31 });
        expect(augustStrip).toMatchObject({ from: 1, to: 6 });
        expect(july.days[30]?.strips.map(({ event: item }) => item.id)).toContain('icml-2027-in-rio-de-janeiro');
        expect(august.days[0]?.strips.map(({ event: item }) => item.id)).toContain('icml-2027-in-rio-de-janeiro');
        expect(august.days[5]?.strips.map(({ event: item }) => item.id)).toContain('icml-2027-in-rio-de-janeiro');
        expect(july.entries.some(({ day, event: item }) => day === 31 && item.id === 'icml-2027-in-rio-de-janeiro')).toBe(true);
        expect(august.entries.some(({ day, event: item }) => day === 1 && item.id === 'icml-2027-in-rio-de-janeiro')).toBe(true);
    });

    test('formats single dates and same- or cross-month ranges', () => {
        expect(formatRange(event('same-month', { date: '2027-02-15', end_date: '2027-02-18' }))).toBe('Feb 15 – 18');
        expect(formatRange(event('cross-month', { date: '2027-07-31', end_date: '2027-08-06' }))).toBe('Jul 31 – Aug 6');
        expect(formatRange(event('single', { date: '2027-02-15' }))).toBe('Feb 15');
        expect(formatRange(event('undated', { date: null }))).toBe('Date to be announced');
    });

    test('includes the expected number of entries in the February dataset', () => {
        expect(buildMonth(EVENTS, YEAR, 2).entries.length).toBe(18);
    });
});
