import { describe, expect, test } from 'bun:test';
import type { CalendarEvent } from './data';
import {
    canShift,
    eventDayInYear,
    eventsOnDay,
    formatCalendarDateRange,
    monthSlugOf,
    parseViewState,
    scheduleGroups,
    SEARCH_RESULT_LIMIT,
    searchCalendar,
    searchCalendarWithTotal,
    shiftDate,
    todayInYear,
    viewHref,
    viewTitle,
    weekDays,
    weekPanelDate,
    weekStart,
    type SearchScope,
    type ViewState,
} from './nav';

function event(id: string, overrides: Partial<CalendarEvent> = {}): CalendarEvent {
    return {
        id,
        date: '2024-02-12',
        title: id,
        summary: `Summary for ${id}`,
        entity: 'Sample Lab',
        model: null,
        region: 'North America',
        category: 'model-release',
        tier: 'hero',
        source_url: `https://example.com/${id}`,
        source_type: 'official-blog',
        confidence: 'historical',
        last_verified: '2026-12-09',
        ...overrides,
    };
}

const state = (view: ViewState['view'], date: string): ViewState => ({ view, date });

describe('calendar navigation helpers', () => {
    test('maps local today into the requested year and clamps leap day', () => {
        expect(todayInYear(2027, new Date(2024, 1, 29, 12))).toBe('2027-02-28');
        expect(todayInYear(2028, new Date(2024, 1, 29, 12))).toBe('2028-02-29');
        expect(todayInYear(2027, new Date(2027, 0, 1, 9))).toBe('2027-01-01');
        expect(todayInYear(2027, new Date(2027, 5, 15, 9))).toBe('2027-06-15');
    });

    test('starts weeks on Sunday and returns all seven dates across year boundaries', () => {
        expect(weekStart('2027-01-01')).toBe('2026-12-27');
        expect(weekDays('2027-01-01')).toEqual([
            '2026-12-27',
            '2026-12-28',
            '2026-12-29',
            '2026-12-30',
            '2026-12-31',
            '2027-01-01',
            '2027-01-02',
        ]);
    });

    test('shifts by view and clamps to the calendar year', () => {
        expect(shiftDate(state('day', '2027-06-12'), 1)).toBe('2027-06-13');
        expect(shiftDate(state('week', '2027-06-20'), 1)).toBe('2027-06-27');
        expect(shiftDate(state('schedule', '2027-06-20'), -1)).toBe('2027-06-13');
        expect(shiftDate(state('month', '2027-06-12'), 1)).toBe('2027-07-01');
        expect(shiftDate(state('day', '2027-01-01'), -1)).toBe('2027-01-01');
        expect(shiftDate(state('week', '2027-12-31'), 1)).toBe('2027-12-31');
    });

    test('disables navigation past the year edges', () => {
        expect(canShift(state('month', '2027-01-01'), -1, 2027)).toBe(false);
        expect(canShift(state('month', '2027-12-01'), 1, 2027)).toBe(false);
        expect(canShift(state('week', '2027-01-01'), -1, 2027)).toBe(false);
        expect(canShift(state('day', '2027-12-31'), 1, 2027)).toBe(false);
        expect(canShift(state('month', '2027-01-01'), 1, 2027)).toBe(true);
    });

    test('allows week shifts when the target week overlaps the year', () => {
        const january = state('week', '2027-01-05');
        const december = state('week', '2027-12-25');

        expect(canShift(january, -1, 2027)).toBe(true);
        expect(shiftDate(january, -1)).toBe('2027-01-01');
        expect(weekDays(shiftDate(january, -1)).slice(5)).toEqual(['2027-01-01', '2027-01-02']);
        expect(canShift(december, 1, 2027)).toBe(true);
        expect(shiftDate(december, 1)).toBe('2027-12-31');
        expect(weekDays(shiftDate(december, 1)).slice(0, 6)).toEqual([
            '2027-12-26',
            '2027-12-27',
            '2027-12-28',
            '2027-12-29',
            '2027-12-30',
            '2027-12-31',
        ]);
    });

    test('builds month and query-string view links', () => {
        expect(monthSlugOf('2027-06-12')).toBe('june');
        expect(viewHref(state('month', '2027-06-12'), 2027)).toBe('/calendar/2027/june');
        expect(viewHref(state('week', '2027-06-20'), 2027))
            .toBe('/calendar/2027/june?view=week&date=2027-06-20');
    });

    test('keeps the week panel selected inside the week and falls back to its first entry', () => {
        const week = weekDays('2027-06-01');
        expect(weekPanelDate(week, '2027-06-01', ['2027-06-02'])).toBe('2027-06-01');
        expect(weekPanelDate(week, '2027-06-10', ['2027-06-03', '2027-05-31'])).toBe('2027-05-31');
        expect(weekPanelDate(week, '2027-06-10', [])).toBeNull();
    });

    test('parses requested views and falls back for invalid dates', () => {
        expect(parseViewState('?view=week&date=2027-06-20', 6, 2027, '2027-12-10'))
            .toEqual({ view: 'week', date: '2027-06-20' });
        expect(parseViewState('?view=unknown&date=2027-06-20', 6, 2027, '2027-12-10'))
            .toEqual({ view: 'month', date: '2027-06-20' });
        expect(parseViewState('?view=day&date=2026-06-20', 6, 2027, '2027-12-10'))
            .toEqual({ view: 'day', date: '2027-06-01' });
        expect(parseViewState('?view=schedule&date=2027-02-30', 12, 2027, '2027-12-10'))
            .toEqual({ view: 'schedule', date: '2027-12-10' });
        expect(parseViewState('', 12, 2027, '2027-12-10'))
            .toEqual({ view: 'month', date: '2027-12-10' });
    });

    test('ignores topic when parsing state and rewrites view links normally', () => {
        const month = parseViewState('?topic=conference', 6, 2027, '2027-06-10');
        expect(month).toEqual({ view: 'month', date: '2027-06-10' });
        expect(viewHref(month, 2027)).toBe('/calendar/2027/june');

        const week = parseViewState('?topic=conference&view=week&date=2027-06-10', 6, 2027, '2027-12-10');
        expect(week).toEqual({ view: 'week', date: '2027-06-10' });
        expect(viewHref(week, 2027)).toBe('/calendar/2027/june?view=week&date=2027-06-10');
    });

    test('formats month, cross-month week, day, and schedule titles', () => {
        expect(viewTitle(state('month', '2027-06-20'))).toEqual({ title: 'June 2027' });
        expect(viewTitle(state('week', '2027-06-30'))).toEqual({ title: 'Jun 27 to Jul 3', sub: '2027' });
        expect(viewTitle(state('day', '2027-06-12'))).toEqual({ title: 'Saturday, June 12' });
        expect(viewTitle(state('schedule', '2027-06-12'))).toEqual({ title: 'From June 12' });
    });

    test('formats same-month, cross-month, and cross-year event ranges', () => {
        expect(formatCalendarDateRange('2027-06-01', '2027-06-05')).toBe('Jun 1 to 5');
        expect(formatCalendarDateRange('2027-06-28', '2027-07-02')).toBe('Jun 28 to Jul 2');
        expect(formatCalendarDateRange('2026-12-30', '2027-01-02')).toBe('Dec 30 to Jan 2');
    });

    test('maps historical anniversaries, dated events, and undated records into the year', () => {
        expect(eventDayInYear(event('leap', { date: '2024-02-29' }), 2027)).toBe('2027-02-28');
        expect(eventDayInYear(event('dated', { date: '2027-08-14', confidence: 'confirmed' }), 2027))
            .toBe('2027-08-14');
        expect(eventDayInYear(event('other-year', { date: '2026-08-14', confidence: 'confirmed' }), 2027))
            .toBeNull();
        expect(eventDayInYear(event('forecast', { date: null, confidence: 'prediction' }), 2027)).toBeNull();
    });

    test('returns multi-day running events and ordered anniversaries for a day', () => {
        const events = [
            event('multi', { date: '2027-02-10', end_date: '2027-02-12', confidence: 'confirmed', tier: 'minor' }),
            event('history-standard', { date: '2018-02-11', tier: 'standard' }),
            event('history-old-hero', { date: '2016-02-11', tier: 'hero' }),
            event('history-new-hero', { date: '2022-02-11', tier: 'hero' }),
            event('leap', { date: '2024-02-29', tier: 'minor' }),
        ];
        const result = eventsOnDay(events, '2027-02-11');

        expect(result.running.map(({ id }) => id)).toEqual(['multi']);
        expect(result.history.map(({ id }) => id)).toEqual([
            'history-new-hero',
            'history-old-hero',
            'history-standard',
        ]);
        expect(eventsOnDay(events, '2027-02-28').history.map(({ id }) => id)).toContain('leap');
    });

    test('groups each running event once and marks one already underway at the first date', () => {
        const events = [
            event('summit', { date: '2027-06-14', end_date: '2027-06-17', confidence: 'confirmed' }),
            event('one-day', { date: '2027-06-14', confidence: 'announced' }),
            event('history', { date: '2017-06-15', confidence: 'historical' }),
        ];
        const groups = scheduleGroups(events, '2027-06-14', 10);

        expect(groups.map((group) => group.iso)).toEqual(['2027-06-14', '2027-06-15']);
        expect(groups[0]?.running.map(({ event: item, continues }) => [item.id, continues])).toEqual([
            ['summit', false],
            ['one-day', false],
        ]);
        expect(groups[1]?.history.map(({ id }) => id)).toEqual(['history']);
        expect(scheduleGroups(events, '2027-06-15', 10)).toEqual([
            {
                iso: '2027-06-15',
                running: [{ event: events[0]!, continues: true }],
                history: [events[2]!],
            },
        ]);
    });

    test('limits schedule groups and rejects invalid starting dates', () => {
        const events = [
            event('first', { date: '2027-06-14', confidence: 'confirmed' }),
            event('second', { date: '2027-06-15', confidence: 'confirmed' }),
        ];

        expect(scheduleGroups(events, '2027-06-14', 1).map(({ iso }) => iso)).toEqual(['2027-06-14']);
        expect(scheduleGroups(events, '2027-06-31', 10)).toEqual([]);
    });
});

describe('calendar search', () => {
    const options = { scope: 'all' as const, pageMonth: 6, year: 2027 };

    test('links dated confirmed and announced search results to their event pages', () => {
        const events = [
            event('confirmed-page', { date: '2027-06-12', confidence: 'confirmed' }),
            event('announced-page', { date: '2027-06-13', confidence: 'announced' }),
        ];
        const hits = searchCalendar(events, 'page', options);

        expect(hits.map((hit) => hit.href)).toEqual([
            '/calendar/2027/events/confirmed-page',
            '/calendar/2027/events/announced-page',
        ]);
    });

    test('normalises diacritics and ranks title, entity, and other-field matches', () => {
        const events = [
            event('title-start', { title: 'Open Atlas', date: '2027-06-12', confidence: 'confirmed' }),
            event('title-word', { title: 'A new Open model', date: '2027-06-13', confidence: 'confirmed' }),
            event('entity-match', { title: 'Model release', entity: 'Open Lab', date: '2027-06-14', confidence: 'confirmed' }),
            event('summary-match', { title: 'Model release two', summary: 'Open research', date: '2027-06-15', confidence: 'confirmed' }),
            event('city-match', { title: 'Conference', location: 'Montréal, Canada', date: '2027-06-16', confidence: 'confirmed' }),
        ];
        const openHits = searchCalendar(events, 'open', options).filter((hit) => hit.kind === 'event');
        expect(openHits.map((hit) => hit.event?.id)).toEqual([
            'title-start',
            'title-word',
            'entity-match',
            'summary-match',
        ]);
        expect(openHits.map(({ score }) => score)).toEqual([100, 60, 30, 10]);
        expect(searchCalendar(events, 'montreal', options).map((hit) => hit.event?.id)).toContain('city-match');
    });

    test('applies month, open-weight, conference, and history scopes', () => {
        const events = [
            event('june-open', {
                title: 'Open model',
                date: '2027-06-12',
                confidence: 'confirmed',
                open_weights: true,
                category: 'conference',
            }),
            event('july-open', {
                title: 'Open model July',
                date: '2027-07-12',
                confidence: 'confirmed',
                open_weights: true,
                category: 'model-release',
            }),
            event('june-history', { title: 'Open history', date: '2020-06-12', confidence: 'historical' }),
        ];
        const ids = (scope: SearchScope) =>
            searchCalendar(events, 'open', { ...options, scope })
                .filter((hit) => hit.kind === 'event')
                .map((hit) => hit.event?.id);

        expect(ids('month')).toEqual(['june-open', 'june-history']);
        expect(ids('open')).toEqual(['june-open', 'july-open']);
        expect(ids('conference')).toEqual(['june-open']);
        expect(ids('history')).toEqual(['june-history']);
    });

    test('returns the uncapped total for open-scope results', () => {
        const events = Array.from({ length: SEARCH_RESULT_LIMIT + 4 }, (_, index) =>
            event(`open-${index}`, {
                title: `Open model ${index}`,
                date: `2027-06-${String(index + 1).padStart(2, '0')}`,
                confidence: 'confirmed',
                open_weights: true,
            }),
        );
        const result = searchCalendarWithTotal(events, 'open', { ...options, scope: 'open' });

        expect(result.total).toBeGreaterThan(SEARCH_RESULT_LIMIT);
        expect(result.total).toBe(events.length);
        expect(result.eventResultsCapped).toBe(true);
        expect(result.hits).toHaveLength(SEARCH_RESULT_LIMIT);
        expect(searchCalendar(events, 'open', { ...options, scope: 'open' })).toEqual(result.hits);
    });

    test('matches running events in overlapping months and predictions in December', () => {
        const events = [
            event('colt', {
                title: 'COLT open conference',
                date: '2027-06-28',
                end_date: '2027-07-02',
                confidence: 'confirmed',
            }),
            event('december-prediction', {
                title: 'Open model forecast',
                date: null,
                confidence: 'prediction',
            }),
        ];
        const ids = (pageMonth: number) =>
            searchCalendar(events, 'open', { ...options, scope: 'month', pageMonth })
                .filter((hit) => hit.kind === 'event')
                .map((hit) => hit.event?.id);

        expect(ids(6)).toContain('colt');
        expect(ids(7)).toContain('colt');
        expect(ids(12)).toContain('december-prediction');
        expect(ids(11)).not.toContain('december-prediction');
    });

    test('keeps month-name matches inside the current month scope', () => {
        expect(searchCalendar([], 'open weights', { ...options, scope: 'month' })).toEqual([]);
    });

    test('adds month hits and uses special links for predictions and undated expected events', () => {
        const events = [
            event('dated', { title: 'Open event', date: '2027-06-12', confidence: 'confirmed' }),
            event('prediction', { title: 'Open forecast', date: null, confidence: 'prediction' }),
            event('expected', { title: 'Open conference', date: null, confidence: 'expected', category: 'conference' }),
        ];
        const hits = searchCalendar(events, 'open', options);
        const eventHits = hits.filter((hit) => hit.kind === 'event');

        expect(hits.some((hit) => hit.kind === 'month' && hit.month === 2)).toBe(true);
        expect(eventHits.find((hit) => hit.event?.id === 'dated')?.href)
            .toBe('/calendar/2027/events/dated');
        expect(eventHits.find((hit) => hit.event?.id === 'prediction')?.href)
            .toBe('/calendar/2027/december#predictions');
        expect(eventHits.find((hit) => hit.event?.id === 'expected')?.href)
            .toBe('/calendar/2027#cal-year-undated-h');
        expect(searchCalendar(events, '', options)).toEqual([]);
    });

    test('limits event results while keeping at most two month hits', () => {
        const events = Array.from({ length: 12 }, (_, index) =>
            event(`result-${index}`, {
                title: `Open model ${index}`,
                date: `2027-06-${String(index + 1).padStart(2, '0')}`,
                confidence: 'confirmed',
            }),
        );
        const hits = searchCalendar(events, 'open', { ...options, limit: 3 });

        expect(hits.filter((hit) => hit.kind === 'event')).toHaveLength(3);
        expect(hits.filter((hit) => hit.kind === 'month')).toHaveLength(1);
    });
});
