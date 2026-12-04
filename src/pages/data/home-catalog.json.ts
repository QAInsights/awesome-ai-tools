import type { APIRoute } from 'astro';
import { getAllTools } from '../../lib/tools';

export const prerender = true;

export const GET: APIRoute = () =>
    Response.json(getAllTools().map(({ enriched: _e, ...seed }) => seed));
