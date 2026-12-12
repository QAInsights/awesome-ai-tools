import { describe, expect, test } from 'bun:test';
import { EVENTS, YEAR } from '../../../src/lib/calendar/data';
import { eventPageEvents } from '../../../src/lib/calendar/event-pages';
import { GET } from '../../../src/pages/calendar/[year]/events/[id]/countdown.svg';
import { GET as getYearBadge } from '../../../src/pages/calendar/[year]/countdown.svg';

const event = eventPageEvents(EVENTS, YEAR)[0]!;

describe('calendar countdown SVG route', () => {
    test('returns a cached, noindex SVG for a dated event', async () => {
        const response = await GET({ params: { year: String(YEAR), id: event.id } } as never);
        const svg = await response.text();
        expect(response.status).toBe(200);
        expect(response.headers.get('Content-Type')).toBe('image/svg+xml; charset=utf-8');
        expect(response.headers.get('Cache-Control')).toBe('public, max-age=3600');
        expect(response.headers.get('X-Robots-Tag')).toBe('noindex');
        expect(svg).toContain('<svg xmlns="http://www.w3.org/2000/svg" width="480" height="96"');
    });

    test('returns a plain-text 404 for unknown years and ids', async () => {
        const unknownYear = await GET({ params: { year: String(YEAR + 1), id: event.id } } as never);
        const unknownEvent = await GET({ params: { year: String(YEAR), id: 'not-an-event' } } as never);
        expect(unknownYear.status).toBe(404);
        expect(unknownYear.headers.get('Content-Type')).toBe('text/plain; charset=utf-8');
        expect(await unknownEvent.text()).toBe('Not found');
        expect(unknownEvent.status).toBe(404);
    });

    test('returns the next-event year badge with cache and noindex headers', async () => {
        const response = await getYearBadge({ params: { year: String(YEAR) } } as never);
        const svg = await response.text();
        expect(response.status).toBe(200);
        expect(response.headers.get('Content-Type')).toBe('image/svg+xml; charset=utf-8');
        expect(response.headers.get('Cache-Control')).toBe('public, max-age=3600');
        expect(response.headers.get('X-Robots-Tag')).toBe('noindex');
        expect(svg).toContain('<svg xmlns="http://www.w3.org/2000/svg" width="480" height="96"');
    });

    test('returns a plain-text 404 for an unknown year badge', async () => {
        const response = await getYearBadge({ params: { year: String(YEAR + 1) } } as never);
        expect(response.status).toBe(404);
        expect(response.headers.get('Content-Type')).toBe('text/plain; charset=utf-8');
        expect(response.headers.get('X-Robots-Tag')).toBe('noindex');
    });
});
