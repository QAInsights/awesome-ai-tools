import type { APIRoute } from 'astro';
import { EVENTS, YEAR } from '../../../../../lib/calendar/data';
import { countdownBadgeSvg } from '../../../../../lib/calendar/countdown-badge';
import { hasEventPage } from '../../../../../lib/calendar/event-pages';

export const prerender = false;

export const GET: APIRoute = ({ params }) => {
    const event = EVENTS.find((item) => item.id === params.id && hasEventPage(item, YEAR));
    if (params.year !== String(YEAR) || !event) {
        return new Response('Not found', {
            status: 404,
            headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Robots-Tag': 'noindex' },
        });
    }
    return new Response(countdownBadgeSvg(event, new Date()), {
        headers: {
            'Content-Type': 'image/svg+xml; charset=utf-8',
            'Cache-Control': 'public, max-age=3600',
            'X-Robots-Tag': 'noindex',
        },
    });
};
