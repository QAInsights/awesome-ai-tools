import { describe, expect, test } from 'bun:test';
import {
    buildDropCalendarMonth,
    buildDropCalendarMonths,
    buildDropShareLinks,
    daysBetweenDropDates,
    getDropDayCount,
    getDropVelocity,
    isDropDate,
    type DropDay,
} from './drops';

const makeDay = (date: string, toolCount: number, removedCount = 0): DropDay => ({
    date,
    tools: Array.from({ length: toolCount }, (_, i) => ({
        slug: `tool-${date}-${i}`,
        name: `Tool ${i}`,
        company: 'Acme',
        category: 'Terminal & CLI Agents',
        categoryClean: 'Terminal & CLI Agents',
        categoryShort: 'CLI Agents',
        notes: 'Test tool',
        url: 'https://example.com',
        enriched: null,
    })),
    removed: Array.from({ length: removedCount }, (_, i) => ({
        slug: `removed-${date}-${i}`,
        name: `Removed ${i}`,
        company: 'OldCo',
        category: 'CLI Agents',
        addedAt: date,
    })),
});

describe('drops helpers', () => {
    test('isDropDate validates real YYYY-MM-DD dates', () => {
        expect(isDropDate('2026-11-27')).toBe(true);
        expect(isDropDate('2026-02-30')).toBe(false);
        expect(isDropDate('not-a-date')).toBe(false);
    });

    test('daysBetweenDropDates computes UTC day deltas', () => {
        expect(daysBetweenDropDates('2026-11-27', '2026-11-27')).toBe(0);
        expect(daysBetweenDropDates('2026-11-27', '2026-11-21')).toBe(6);
        expect(daysBetweenDropDates('2026-11-27', '2026-10-28')).toBe(30);
    });

    test('getDropVelocity aggregates latest, 7-day, and 30-day counts', () => {
        const days = [
            makeDay('2026-11-27', 2),
            makeDay('2026-11-25', 3),
            makeDay('2026-11-21', 1, 1), // 6 days ago -> inside 7d window
            makeDay('2026-11-10', 4),    // 17 days ago -> inside 30d window
            makeDay('2026-10-01', 5),    // >30 days ago
        ];
        expect(getDropVelocity(days)).toEqual({
            latestCount: 2,
            weekCount: 7,
            monthCount: 11,
            totalTools: 16,
            totalDays: 5,
        });
    });

    test('buildDropCalendarMonth generates Monday-first grid with drop counts', () => {
        const days = [makeDay('2026-11-27', 2), makeDay('2026-11-24', 3)];
        const cal = buildDropCalendarMonth('2026-11-27', days);
        expect(cal.label).toBe('Nov 2026');
        expect(cal.cells.length % 7).toBe(0);
        const nov27 = cal.cells.find(c => c.date === '2026-11-27');
        const nov24 = cal.cells.find(c => c.date === '2026-11-24');
        expect(nov27).toEqual({
            date: '2026-11-27',
            dayNumber: 27,
            inMonth: true,
            dropCount: 2,
            isLatest: true,
        });
        expect(nov24?.dropCount).toBe(3);
        expect(nov24?.isLatest).toBe(false);
    });

    test('buildDropCalendarMonths returns newest-first months down to earliest without future months', () => {
        const days = [makeDay('2026-11-27', 2), makeDay('2026-09-10', 1)];
        const months = buildDropCalendarMonths(days);
        expect(months.map(m => m.key)).toEqual(['2026-11', '2026-10', '2026-09']);
        expect(months[0]?.cells.some(c => c.isLatest && c.date === '2026-11-27')).toBe(true);
        expect(months[1]?.cells.some(c => c.isLatest)).toBe(false);
        expect(months[2]?.cells.find(c => c.date === '2026-09-10')?.dropCount).toBe(1);
    });

    test('getDropDayCount and buildDropShareLinks format canonical and share URLs', () => {
        const day = makeDay('2026-11-27', 2, 1);
        expect(getDropDayCount(day)).toBe(3);
        const links = buildDropShareLinks(day);
        expect(links.pageUrl).toBe('https://ai.dosa.dev/new/2026-11-27');
        expect(links.xUrl).toContain('x.com/intent/post');
        expect(links.xUrl).toContain(encodeURIComponent(links.pageUrl));
        expect(links.linkedInUrl).toContain('linkedin.com/sharing/share-offsite');
    });
});
