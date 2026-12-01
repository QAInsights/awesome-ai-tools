import type { APIRoute } from 'astro';
import { ship100Markdown } from '../../lib/ship-100';

export const GET: APIRoute = () => new Response(ship100Markdown(50), {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
});
