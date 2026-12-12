import { describe, expect, test } from 'bun:test';
import { DATA_AS_OF, EVENTS, YEAR, type CalendarEvent } from './data';
import { buildIcs } from '../../../scripts/calendar/exports.js';
import {
    endDateLabel,
    eventPageEvents,
    eventPagePath,
    eventPageSchemaItem,
    googleCalendarUrl,
    hasEventPage,
    outlookCalendarUrl,
    shortDate,
    yearCrew,
} from './event-pages';

function event(overrides: Partial<CalendarEvent> = {}): CalendarEvent {
    return {
        id: 'example-event',
        date: `${YEAR}-06-01`,
        title: 'AI Event',
        summary: 'A calendar event.',
        entity: 'Example Lab',
        model: null,
        region: 'North America',
        category: 'conference',
        tier: 'standard',
        source_url: 'https://example.com/event',
        source_type: 'event-site',
        confidence: 'confirmed',
        last_verified: DATA_AS_OF,
        ...overrides,
    };
}

describe('event pages', () => {
    test('includes only dated confirmed or announced events in the requested year', () => {
        const result = eventPageEvents(EVENTS, YEAR);
        const recount = EVENTS.filter((item) =>
            (item.confidence === 'confirmed' || item.confidence === 'announced') &&
            item.date?.startsWith(`${YEAR}-`),
        );

        expect(result).toHaveLength(recount.length);
        expect(result).toHaveLength(45);
        expect(result.every((item) => hasEventPage(item, YEAR))).toBe(true);
        expect(result.some((item) => item.confidence === 'historical' || item.confidence === 'prediction')).toBe(false);
        expect(EVENTS.some((item) => item.confidence === 'historical')).toBe(true);
        expect(EVENTS.some((item) => item.confidence === 'prediction')).toBe(true);
        expect(EVENTS.some((item) => !item.date)).toBe(true);
        expect(result).toEqual([...result].sort((a, b) => a.date!.localeCompare(b.date!) || a.title.localeCompare(b.title)));
        expect(hasEventPage(event({ confidence: 'expected' }), YEAR)).toBe(false);
        expect(hasEventPage(event({ date: '2026-06-01' }), YEAR)).toBe(false);
    });

    test('returns one earliest event per year-crew entity in date order', () => {
        const dated = eventPageEvents(EVENTS, YEAR);
        const crew = yearCrew(EVENTS, YEAR);
        const entities = new Set(dated.map((item) => item.entity));

        expect(crew).toHaveLength(entities.size);
        expect(new Set(crew.map((item) => item.entity)).size).toBe(entities.size);
        expect(crew.map(({ event: item }) => item.date)).toEqual(
            [...crew].map(({ event: item }) => item.date).sort(),
        );
        for (const { entity, event: item } of crew) {
            expect(item).toEqual(dated.find((candidate) => candidate.entity === entity));
        }

        const repeated = [
            event({ id: 'later', entity: 'Example Lab', date: `${YEAR}-06-02` }),
            event({ id: 'earlier', entity: 'Example Lab', date: `${YEAR}-06-01` }),
        ];
        expect(yearCrew(repeated, YEAR)).toEqual([{ entity: 'Example Lab', event: repeated[1] }]);
    });

    test('builds the event-page path and shares date labels with the month page', () => {
        const item = event({ id: 'sample-conference' });

        expect(eventPagePath(item, YEAR)).toBe('/calendar/2027/events/sample-conference');
        expect(shortDate('2027-06-01')).toBe('Jun 1');
        expect(endDateLabel('2027-06-01', '2027-06-03')).toBe('3');
        expect(endDateLabel('2027-06-30', '2027-07-02')).toBe('Jul 2');
    });

    test('points event-page schema to the page and preserves the source URL', () => {
        const item = EVENTS.find((candidate) => hasEventPage(candidate, YEAR))!;
        expect(eventPageSchemaItem(item, YEAR)).toMatchObject({
            '@type': 'Event',
            url: `https://ai.dosa.dev${eventPagePath(item, YEAR)}`,
            sameAs: item.source_url,
        });
    });

    test('includes Google event fields in every conference schema only', () => {
        const withoutEventSchema = eventPageEvents(EVENTS, YEAR)
            .filter((item) => !eventPageSchemaItem(item, YEAR))
            .map((item) => item.id);
        expect(withoutEventSchema).toEqual(['eu-ai-act-sandboxes-due', 'eu-ai-act-high-risk-rules-apply']);

        for (const item of eventPageEvents(EVENTS, YEAR)) {
            const schema = eventPageSchemaItem(item, YEAR);
            if (!schema) continue;
            const location = schema.location as { name?: unknown; address?: Record<string, unknown> };
            const image = schema.image as { url?: unknown };
            const organizer = schema.organizer as { url?: unknown };
            const performer = schema.performer as { name?: unknown };

            expect(item.category).toBe('conference');
            expect(typeof location.name).toBe('string');
            expect(typeof location.address).toBe('object');
            expect(Object.keys(location.address ?? {}).length).toBeGreaterThan(1);
            expect(typeof image.url).toBe('string');
            expect(typeof organizer.url).toBe('string');
            expect(typeof performer.name).toBe('string');
        }
    });

    test('does not use calls for papers as ticket links', () => {
        for (const id of ['facct-2027', 'kdd-2027-in-san-jose']) {
            const item = EVENTS.find((candidate) => candidate.id === id)!;
            expect(eventPageSchemaItem(item, YEAR)?.offers).toBeUndefined();
        }
    });

    test('serializes state-only locations as regions rather than cities', () => {
        const item = EVENTS.find((candidate) => candidate.id === 'iclr-2027-in-california')!;
        expect(eventPageSchemaItem(item, YEAR)).toMatchObject({
            location: {
                address: {
                    addressRegion: 'California',
                    addressCountry: 'United States',
                },
            },
        });
        const address = (eventPageSchemaItem(item, YEAR)?.location as { address?: Record<string, unknown> }).address;
        expect(address?.addressLocality).toBeUndefined();
    });

    test('uses official organizer URLs when the primary source is news', () => {
        const item = EVENTS.find((candidate) => candidate.id === 'microsoft-build-in-san-francisco')!;
        expect(eventPageSchemaItem(item, YEAR)).toMatchObject({
            organizer: { url: 'https://register.buildinfo.microsoft.com' },
            offers: { url: 'https://register.buildinfo.microsoft.com/' },
        });
    });

    test('uses encoded calendar links and exclusive end dates', () => {
        const item = event({
            title: 'AI & "Tools"',
            summary: 'Talk, review; & plan',
            date: '2027-06-01',
            end_date: '2027-06-03',
            location: 'San José, Hall A & B',
        });
        const google = new URL(googleCalendarUrl(item));
        const outlook = new URL(outlookCalendarUrl(item));
        const pageUrl = 'https://ai.dosa.dev/calendar/2027/events/example-event';

        expect(google.origin + google.pathname).toBe('https://calendar.google.com/calendar/render');
        expect(google.searchParams.get('text')).toBe('AI & "Tools"');
        expect(google.searchParams.get('dates')).toBe('20270601/20270604');
        expect(google.searchParams.get('details')).toBe(`Talk, review; & plan\n${pageUrl}`);
        expect(google.searchParams.get('location')).toBe('San José, Hall A & B');
        expect(googleCalendarUrl(item)).toContain('text=AI%20%26%20%22Tools%22');

        expect(outlook.origin + outlook.pathname).toBe('https://outlook.live.com/calendar/0/action/compose');
        expect(outlook.searchParams.get('subject')).toBe('AI & "Tools"');
        expect(outlook.searchParams.get('startdt')).toBe('2027-06-01');
        expect(outlook.searchParams.get('enddt')).toBe('2027-06-04');
        expect(outlook.searchParams.get('allday')).toBe('true');
        expect(outlook.searchParams.get('body')).toBe(`Talk, review; & plan\n${pageUrl}`);
        expect(outlook.searchParams.get('location')).toBe('San José, Hall A & B');
        expect(outlookCalendarUrl(item)).toContain('subject=AI%20%26%20%22Tools%22');
    });

    test('builds a single-event ICS whose URL points to the event page', () => {
        const item = EVENTS.find((candidate) => hasEventPage(candidate, YEAR))!;
        const ics = buildIcs([item], 'events', { year: YEAR, dataAsOf: DATA_AS_OF });

        expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
        expect(ics).toContain(`URL:https://ai.dosa.dev${eventPagePath(item, YEAR)}`);
    });
});
