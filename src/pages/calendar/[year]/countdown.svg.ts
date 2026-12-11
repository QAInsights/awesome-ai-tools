import type { APIRoute } from 'astro';
import { EVENTS, YEAR } from '../../../lib/calendar/data';
import { countdownBadgeSvg } from '../../../lib/calendar/countdown-badge';
import { pickNextIndex } from '../../../lib/calendar/embed';
import { eventPageEvents } from '../../../lib/calendar/event-pages';

export const prerender = false;

const events = eventPageEvents(EVENTS, YEAR);

export const GET: APIRoute = ({ params }) => {
    if (params.year !== String(YEAR)) {
        return new Response('Not found', {
            status: 404,
            headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Robots-Tag': 'noindex' },
        });
    }

    const now = new Date();
    const index = pickNextIndex(events.map((event) => ({
        start: event.date!,
        end: event.end_date ?? event.date!,
    })), now);
    const event = events[index === -1 ? events.length - 1 : index];
    if (!event) {
        return new Response('Not found', {
            status: 404,
            headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Robots-Tag': 'noindex' },
        });
    }

    return new Response(countdownBadgeSvg(event, now), {
        headers: {
            'Content-Type': 'image/svg+xml; charset=utf-8',
            'Cache-Control': 'public, max-age=3600',
            'X-Robots-Tag': 'noindex',
        },
    });
};
