import type { APIRoute, GetStaticPaths } from 'astro';
import config from '../../../../calendar.config.json';
import { DATA_AS_OF, EVENTS, YEAR } from '../../../lib/calendar/data';
import { calendarCopy } from '../../../lib/calendar/seo';

export const getStaticPaths = (() => [{ params: { year: String(YEAR) } }]) satisfies GetStaticPaths;

const fields = [
    'id',
    'date',
    'end_date',
    'title',
    'summary',
    'entity',
    'location',
    'model',
    'region',
    'category',
    'tier',
    'source_url',
    'confidence',
    'open_weights',
    'license',
    'attributed_to',
] as const;

export const GET: APIRoute = ({ params }) => {
    if (params.year !== String(YEAR)) return new Response('Not found', { status: 404 });

    const events = EVENTS.map((event) => {
        const sanitized: Record<string, string | boolean | null> = {};
        for (const field of fields) {
            const value = event[field];
            if (value === undefined) continue;
            sanitized[field] = typeof value === 'string' ? calendarCopy(value) : value;
        }
        return sanitized;
    });

    return new Response(JSON.stringify({ year: YEAR, data_as_of: DATA_AS_OF, events }), {
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            ...(config.preview ? { 'X-Robots-Tag': 'noindex' } : {}),
        },
    });
};
