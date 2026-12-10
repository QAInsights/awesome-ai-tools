import type { APIRoute, GetStaticPaths } from 'astro';
import config from '../../../../calendar.config.json';
import { buildMonth, EVENTS, YEAR } from '../../../lib/calendar/data';
import { monthBySlug } from '../../../lib/calendar/tokens';
import { monthMarkdown } from '../../../lib/calendar/seo';

export const getStaticPaths = (() => config.published_months.map((month) => ({
    params: { year: String(YEAR), month },
}))) satisfies GetStaticPaths;

export const GET: APIRoute = ({ params }) => {
    const theme = monthBySlug(params.month ?? '');
    if (!theme) return new Response('Not found', { status: 404 });

    const view = buildMonth(EVENTS, YEAR, theme.index + 1);
    return new Response(monthMarkdown(view, theme, YEAR), {
        headers: {
            'Content-Type': 'text/markdown; charset=utf-8',
            ...(config.preview ? { 'X-Robots-Tag': 'noindex' } : {}),
        },
    });
};
