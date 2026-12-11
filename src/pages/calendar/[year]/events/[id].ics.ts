import type { APIRoute, GetStaticPaths } from 'astro';
import config from '../../../../../calendar.config.json';
import { DATA_AS_OF, EVENTS, YEAR } from '../../../../lib/calendar/data';
import { eventPageEvents } from '../../../../lib/calendar/event-pages';
import { buildIcs } from '../../../../../scripts/calendar/exports.js';

const events = eventPageEvents(EVENTS, YEAR);

export const getStaticPaths: GetStaticPaths = () => events.map((event) => ({
    params: { year: String(YEAR), id: event.id },
}));

export const GET: APIRoute = ({ params }) => {
    const event = events.find((item) => item.id === params.id);
    if (params.year !== String(YEAR) || !event) return new Response('Not found', { status: 404 });

    return new Response(buildIcs([event], 'events', { year: YEAR, dataAsOf: DATA_AS_OF }), {
        headers: {
            'Content-Type': 'text/calendar; charset=utf-8',
            ...(config.preview ? { 'X-Robots-Tag': 'noindex' } : {}),
        },
    });
};
