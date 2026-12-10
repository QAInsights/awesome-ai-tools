import type { APIRoute, GetStaticPaths } from 'astro';
import config from '../../../calendar.config.json';
import { DATA_AS_OF, EVENTS, YEAR } from '../../lib/calendar/data';
import { calendarYearMarkdown } from '../../lib/calendar/seo';

export const getStaticPaths = (() => [{ params: { year: String(YEAR) } }]) satisfies GetStaticPaths;

export const GET: APIRoute = ({ params }) => {
    if (params.year !== String(YEAR)) return new Response('Not found', { status: 404 });

    return new Response(calendarYearMarkdown(YEAR, EVENTS, DATA_AS_OF), {
        headers: {
            'Content-Type': 'text/markdown; charset=utf-8',
            ...(config.preview ? { 'X-Robots-Tag': 'noindex' } : {}),
        },
    });
};
