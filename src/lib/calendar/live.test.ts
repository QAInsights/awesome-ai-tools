import { describe, expect, test } from 'bun:test';
import { countdown, daysBetween, localIso, pickSurprise, swipeDirection, tickParts, yearProgress } from './live';

function seededRandom(seed: number): () => number {
    let value = seed;
    return () => {
        value += 0x6d2b79f5;
        let next = value;
        next = Math.imul(next ^ (next >>> 15), next | 1);
        next ^= next + Math.imul(next ^ (next >>> 7), next | 61);
        return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
    };
}

const surpriseEvents = [
    { id: 'leap-day', date: '2024-02-29', confidence: 'historical', tier: 'hero' },
    { id: 'launch', date: '2020-07-10', confidence: 'historical', tier: 'standard' },
    { id: 'research', date: '2018-11-01', confidence: 'historical', tier: 'minor' },
    { id: 'future', date: '2027-07-12', confidence: 'confirmed', tier: 'hero' },
    { id: 'undated', date: null, confidence: 'historical', tier: 'minor' },
];

describe('calendar live utilities', () => {
    test('formats local dates and counts whole UTC days', () => {
        expect(localIso(new Date(2027, 5, 9, 23, 59))).toBe('2027-06-09');
        expect(daysBetween('2027-06-09', '2027-06-12')).toBe(3);
        expect(daysBetween('2027-06-12', '2027-06-09')).toBe(-3);
    });

    test('labels tomorrow, later dates, and each inclusive multi-day boundary', () => {
        expect(countdown('2027-06-10', undefined, new Date(2027, 5, 9, 12)))
            .toEqual({ state: 'upcoming', days: 1, label: 'Tomorrow' });
        expect(countdown('2027-06-12', undefined, new Date(2027, 5, 9, 12)))
            .toEqual({ state: 'upcoming', days: 3, label: 'In 3 days' });
        expect(countdown('2027-06-09', undefined, new Date(2027, 5, 9, 12)))
            .toEqual({ state: 'live', days: 0, label: 'Happening now' });
        for (const day of [10, 11, 12]) {
            expect(countdown('2027-06-10', '2027-06-12', new Date(2027, 5, day, 12)))
                .toEqual({ state: 'live', days: 0, label: 'Happening now' });
        }
        expect(countdown('2027-06-10', '2027-06-12', new Date(2027, 5, 13, 12)))
            .toEqual({ state: 'past', days: 0, label: 'Ended' });
    });

    test('returns local-midnight ticker parts and null for elapsed targets', () => {
        const now = new Date(2027, 5, 9, 23, 59, 59);
        expect(tickParts('2027-06-10', now)).toEqual({ d: 0, h: 0, m: 0, s: 1 });
        expect(tickParts('2027-06-09', now)).toBeNull();
        expect(tickParts('2027-06-10', new Date(2027, 5, 10, 0, 0, 0))).toBeNull();
    });

    test('reports year progress before, during, and after the requested year', () => {
        expect(yearProgress(2027, new Date(2026, 11, 31, 12))).toEqual({
            state: 'before',
            dayOfYear: 0,
            totalDays: 365,
            percent: 0,
            daysUntil: 1,
        });
        expect(yearProgress(2027, new Date(2027, 6, 2, 12))).toEqual({
            state: 'during',
            dayOfYear: 183,
            totalDays: 365,
            percent: 50.1,
            daysUntil: 0,
        });
        expect(yearProgress(2027, new Date(2028, 0, 1, 12))).toEqual({
            state: 'after',
            dayOfYear: 365,
            totalDays: 365,
            percent: 100,
            daysUntil: 0,
        });
    });

    test('maps leap-day anniversaries and excludes the last surprise when alternatives exist', () => {
        expect(pickSurprise(surpriseEvents, 2027, null, () => 0))
            .toEqual({ id: 'leap-day', month: 2, day: 28 });
        const pick = pickSurprise(surpriseEvents, 2027, 'launch', seededRandom(42));
        expect(pick).not.toBeNull();
        expect(pick?.id).not.toBe('launch');
        expect(pickSurprise(surpriseEvents, 2027, 'launch', seededRandom(42))).toEqual(pick);
        expect(pickSurprise([surpriseEvents[0]!], 2027, 'leap-day', () => 0))
            .toEqual({ id: 'leap-day', month: 2, day: 28 });
        expect(pickSurprise([surpriseEvents[3]!], 2027, null)).toBeNull();
    });

    test('accepts horizontal swipes only beyond distance, angle, and time thresholds', () => {
        expect(swipeDirection(-60, 0, 699)).toBe(1);
        expect(swipeDirection(60, 0, 699)).toBe(-1);
        expect(swipeDirection(-59, 0, 100)).toBe(0);
        expect(swipeDirection(60, 40, 100)).toBe(0);
        expect(swipeDirection(-100, 0, 700)).toBe(0);
        expect(swipeDirection(100, 0, 900)).toBe(0);
    });
});
