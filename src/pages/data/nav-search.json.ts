import type { APIRoute } from 'astro';
import { getResolvedComparisons } from '../../lib/compare';
import { getMostZapped } from '../../lib/home-lists';
import { getAllTools, getCategorySlug } from '../../lib/tools';

export const prerender = true;

/** Compact index for the site menu search; read by js/site-search-index.js. */
export const GET: APIRoute = () => Response.json({
    tools: getAllTools().map(tool => [tool.slug, tool.name, tool.categoryShort, getCategorySlug(tool.categoryShort), tool.company]),
    pairs: getResolvedComparisons().map(({ a, b }) => [a, b]),
    top: getMostZapped().map(({ tool }) => tool.slug),
});
