/**
 * Build-time static seed data for the homepage directory client hydration.
 * Keeps the raw homepage HTML lean (high content-to-markup ratio) while
 * giving js/app.js the exact same seed payload previously embedded inline.
 */
import type { APIRoute } from 'astro';
import { getAllTools } from '../../lib/tools';

export const GET: APIRoute = () => {
    const seed = getAllTools().map(({ enriched: _e, ...item }) => item);
    return new Response(JSON.stringify(seed), {
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'public, max-age=300, s-maxage=3600',
        },
    });
};
