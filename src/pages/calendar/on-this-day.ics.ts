import type { APIRoute } from 'astro';
import config from '../../../calendar.config.json';
import { DATA_AS_OF, EVENTS, YEAR } from '../../lib/calendar/data';
import { buildIcs } from '../../../scripts/calendar/exports.js';

export const GET: APIRoute = () => new Response(buildIcs(EVENTS, 'on-this-day', {
    year: YEAR,
    dataAsOf: DATA_AS_OF,
    feed: true,
}), {
    headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        ...(config.preview ? { 'X-Robots-Tag': 'noindex' } : {}),
    },
});
