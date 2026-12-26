import { defineConfig, sessionDrivers } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import sitemap from '@astrojs/sitemap';
import mdx from '@astrojs/mdx';
import { remarkReadingTime } from './remark-reading-time.mjs';
import { remarkBlogSections } from './remark-blog-sections.mjs';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { collectNoindexedPaths, normalizePath } from './src/lib/noindex-scan.js';
import { comparisonCounts, facetLastmod, rankFacetTools } from './src/lib/best-facets.js';

// Honest per-URL <lastmod> for the sitemap: tool pages use the enrichment
// pipeline's lastUpdated stamp, blog posts use their pubDate, weekly trending
// pages their snapshot time, calendar overviews their data date, best-of
// pages their monthly refresh. Omit lastmod when the update date is unknown.
function loadLastmodMap() {
    const map = new Map();
    const parseDate = (value) => {
        const time = Date.parse(value ?? '');
        return Number.isNaN(time) ? null : value;
    };
    const maxDate = (values) => values
        .map(parseDate)
        .filter(Boolean)
        .sort((a, b) => Date.parse(a) - Date.parse(b))
        .at(-1);
    const categoryMapping = {
        'AI-Native IDEs & Editors': 'AI IDEs',
        'IDE Extensions & Plugins': 'IDE Plugins',
        'Terminal & CLI Agents': 'CLI Agents',
        'AI-Native Terminals': 'AI Terminals',
        'Autonomous & Async Agents': 'Async Agents',
        'Browser-Based & App Builders': 'Web Builders',
        'AI Code Review & Security': 'Code Review',
        'AI Testing & Quality Assurance': 'QA & Testing',
        'General-Purpose AI Assistants (with Strong Coding Capability)': 'General AI',
        'Personal AI Agents': 'Personal Agents',
        'AI Codebase Knowledge & Generation': 'Codebase AI',
        'Developer Productivity & Workflow': 'Productivity',
        'Editor Platforms with Native AI Features': 'Native Editors',
        'Hardware & Edge AI': 'Hardware & Edge',
    };
    const categorySlug = (category) => (categoryMapping[category] ?? category)
        .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    // Year and month pages display this date and use it for JSON-LD dateModified.
    const calendar = JSON.parse(readFileSync(new URL('./calendar.config.json', import.meta.url), 'utf8'));
    const { data_as_of } = JSON.parse(readFileSync(new URL('./data/calendar/events.json', import.meta.url), 'utf8'));
    if (!calendar.preview && parseDate(data_as_of)) {
        const yearPath = `/calendar/${calendar.year}`;
        map.set(yearPath, data_as_of);
        for (const month of calendar.published_months) map.set(`${yearPath}/${month}`, data_as_of);
    }
    let enriched = [];
    try {
        enriched = JSON.parse(readFileSync(new URL('./public/data/enriched-tools.json', import.meta.url), 'utf8'));
        for (const t of enriched) {
            if (!t?.slug || !t?.lastUpdated || isNaN(Date.parse(t.lastUpdated))) continue;
            map.set(`/tools/${t.slug}`, t.lastUpdated);
            map.set(`/tools/${t.slug}/pricing`, t.lastUpdated);
        }
    } catch { /* enriched data optional */ }
    try {
        const slugs = JSON.parse(readFileSync(new URL('./data/slugs.json', import.meta.url), 'utf8'));
        const updatesBySlug = new Map(enriched.map(t => [t.slug, t.lastUpdated]));
        const updatesByCategory = new Map();
        for (const tool of slugs) {
            const updated = updatesBySlug.get(tool.slug);
            if (!updated) continue;
            const slug = categorySlug(tool.category);
            updatesByCategory.set(slug, [...(updatesByCategory.get(slug) ?? []), updated]);
        }
        for (const [slug, dates] of updatesByCategory) {
            const latest = maxDate(dates);
            if (latest) map.set(`/category/${slug}`, latest);
        }
        // Alternatives pages list the whole category, so they change when any tool in it does
        for (const tool of slugs) {
            const latest = map.get(`/category/${categorySlug(tool.category)}`);
            if (latest) map.set(`/tools/${tool.slug}/alternatives`, latest);
        }
    } catch { /* category data optional */ }
    try {
        const comparisons = JSON.parse(readFileSync(new URL('./data/comparisons.json', import.meta.url), 'utf8'));
        const updatesBySlug = new Map(enriched.map(t => [t.slug, t.lastUpdated]));
        for (const comparison of comparisons) {
            const latest = maxDate([updatesBySlug.get(comparison.a), updatesBySlug.get(comparison.b)]);
            if (latest) map.set(`/compare/${comparison.slug}`, latest);
        }
    } catch { /* comparison data optional */ }
    try {
        const guides = JSON.parse(readFileSync(new URL('./data/switch-guides.json', import.meta.url), 'utf8'));
        const updatesBySlug = new Map(enriched.map(t => [t.slug, t.lastUpdated]));
        for (const guide of guides) {
            const latest = maxDate([updatesBySlug.get(guide.from), updatesBySlug.get(guide.to)]);
            if (latest) map.set(`/switch/${guide.slug}`, latest);
        }
    } catch { /* switch guide data optional */ }
    try {
        const facets = JSON.parse(readFileSync(new URL('./data/best-facets.json', import.meta.url), 'utf8'));
        const slugs = JSON.parse(readFileSync(new URL('./data/slugs.json', import.meta.url), 'utf8'));
        const comparisons = JSON.parse(readFileSync(new URL('./data/comparisons.json', import.meta.url), 'utf8'));
        const enrichedBySlug = new Map(enriched.map(t => [t.slug, t]));
        const tools = slugs.map(t => ({ ...t, enriched: enrichedBySlug.get(t.slug) ?? null }));
        const popularity = comparisonCounts(comparisons);
        for (const facet of facets) {
            const ranked = rankFacetTools(facet, tools, popularity);
            map.set(`/best/${facet.slug}`, facetLastmod(ranked.map(t => t.enriched?.lastUpdated)));
        }
    } catch { /* best-of data optional */ }
    try {
        const blogDir = new URL('./src/content/blog/', import.meta.url);
        const blogDates = [];
        const newsDates = [];
        for (const file of readdirSync(blogDir)) {
            if (!file.endsWith('.mdx')) continue;
            const src = readFileSync(new URL(file, blogDir), 'utf8');
            if (/^draft:\s*true\b/m.test(src)) continue;
            const m = src.match(/^pubDate:\s*["']?(\d{4}-\d{2}-\d{2})/m);
            if (!m) continue;
            map.set(`/blog/${file.replace(/\.mdx$/, '')}`, m[1]);
            blogDates.push(m[1]);
            if (/^tags:\s*\[[^\]]*\bnews\b[^\]]*\]/m.test(src)) newsDates.push(m[1]);
        }
        const latestBlog = maxDate(blogDates);
        const latestNews = maxDate(newsDates);
        if (latestBlog) map.set('/blog', latestBlog);
        if (latestNews) map.set('/news', latestNews);
    } catch { /* blog optional */ }
    try {
        const snapshots = JSON.parse(readFileSync(new URL('./data/trending/snapshots.json', import.meta.url), 'utf8'));
        for (const snapshot of snapshots) {
            if (snapshot?.week && parseDate(snapshot.generatedAt)) map.set(`/trending/${snapshot.week}`, snapshot.generatedAt);
        }
        const latest = maxDate(snapshots.map(s => s?.generatedAt));
        if (latest) map.set('/trending', latest);
    } catch { /* trending optional */ }
    try {
        const stacks = JSON.parse(readFileSync(new URL('./data/curated-stacks.json', import.meta.url), 'utf8'));
        const updatesBySlug = new Map(enriched.map(t => [t.slug, t.lastUpdated]));
        const allDates = [];
        for (const stack of stacks) {
            const latest = maxDate((stack.items ?? []).map(item => updatesBySlug.get(item.slug)));
            if (latest) {
                map.set(`/stacks/explore/${stack.slug}`, latest);
                allDates.push(latest);
            }
        }
        const latestExplore = maxDate(allDates);
        if (latestExplore) map.set('/stacks/explore', latestExplore);
    } catch { /* curated stacks optional */ }
    return map;
}
const lastmodMap = loadLastmodMap();

// Filled from the built HTML just before the sitemap is written, so any page
// rendered with a noindex robots meta (see src/lib/indexing.ts) is left out.
const noindexedPaths = new Set();
function noindexSitemapGuard() {
    return {
        name: 'noindex-sitemap-guard',
        hooks: {
            'astro:build:done': ({ dir, logger }) => {
                for (const path of collectNoindexedPaths(fileURLToPath(dir))) noindexedPaths.add(path);
                logger.info(`${noindexedPaths.size} noindexed pages excluded from the sitemap`);
            },
        },
    };
}

// https://astro.build/config
export default defineConfig({
    site: 'https://ai.dosa.dev',
    // In Astro 6, output:'static' is the unified mode.
    // Pages are statically pre-rendered by default.
    // Server API routes opt into SSR with `export const prerender = false`.
    output: 'static',
    session: {
        driver: sessionDrivers.null(),
    },
    adapter: cloudflare({
        platformProxy: { enabled: true },
        imageService: 'compile',
    }),
    integrations: [
        // Must run before sitemap(): it collects the noindexed paths the filter reads
        noindexSitemapGuard(),
        sitemap({
            customSitemaps: ['https://ai.dosa.dev/sitemap-stacks.xml'],
            // User-only and SSR noindex pages — keep them out of the sitemap too
            // Keep /stacks/explore and /stacks/explore/* indexable while excluding /stacks and /stacks/edit
            filter: (page) => {
                const path = normalizePath(new URL(page).pathname);
                const isPrivateStackPath = path === '/stacks' || (path.startsWith('/stacks/') && path !== '/stacks/explore' && !path.startsWith('/stacks/explore/'));
                return !page.includes('/settings') && !page.includes('/favorites') && !page.includes('/zap') && !page.includes('/admin') && !isPrivateStackPath && !page.includes('/unsubscribe')
                    && !noindexedPaths.has(path);
            },
            serialize(item) {
                // Match Cloudflare's html_handling: "drop-trailing-slash" and canonical URLs
                const parsed = new URL(item.url);
                if (parsed.pathname.length > 1 && parsed.pathname.endsWith('/')) {
                    parsed.pathname = parsed.pathname.replace(/\/+$/, '');
                    item.url = parsed.href;
                }
                const url = item.url;
                const path = parsed.pathname;
                const lastmod = lastmodMap.get(path);
                if (lastmod) item.lastmod = new Date(lastmod).toISOString();
                if (/\/compare\/[^/]+\/$/.test(url) || /\/compare\/[^/]+$/.test(url)) {
                    item.priority = 0.8;
                    item.changefreq = 'weekly';
                } else if (/\/switch\/[^/]+\/?$/.test(url)) {
                    item.priority = 0.8;
                    item.changefreq = 'weekly';
                } else if (/\/tools\/[^/]+\/pricing\/?$/.test(url)) {
                    item.priority = 0.7;
                    item.changefreq = 'weekly';
                } else if (/\/tools\/[^/]+\/alternatives\/?$/.test(url)) {
                    item.priority = 0.7;
                    item.changefreq = 'weekly';
                } else if (/\/tools\/[^/]+\/$/.test(url) || /\/tools\/[^/]+$/.test(url)) {
                    item.priority = 0.7;
                    item.changefreq = 'weekly';
                } else if (/\/best\/[^/]+\/?$/.test(url)) {
                    item.priority = 0.8;
                    item.changefreq = 'monthly';
                } else if (/\/stacks\/explore(\/[^/]+)?\/?$/.test(url)) {
                    item.priority = 0.8;
                    item.changefreq = 'weekly';
                } else if (url === 'https://ai.dosa.dev/') {
                    item.priority = 1.0;
                    item.changefreq = 'daily';
                } else if (url === 'https://ai.dosa.dev/trending/' || url === 'https://ai.dosa.dev/trending') {
                    item.priority = 0.8;
                    item.changefreq = 'weekly';
                } else if (/\/trending\/\d{4}-w\d{2}\/?$/.test(url)) {
                    item.priority = 0.6;
                    item.changefreq = 'yearly';
                } else if (url === 'https://ai.dosa.dev/news/' || url === 'https://ai.dosa.dev/news') {
                    item.priority = 0.8;
                    item.changefreq = 'daily';
                } else if (/\/blog\/today-in-ai-\d{4}-\d{2}-\d{2}\/?$/.test(url)) {
                    item.priority = 0.7;
                    item.changefreq = 'daily';
                } else if (url.includes('/blog/')) {
                    item.priority = 0.6;
                    item.changefreq = 'monthly';
                }
                return item;
            },
        }),
        mdx(),
    ],
    markdown: {
        shikiConfig: {
            theme: 'github-dark',
        },
        remarkPlugins: [remarkReadingTime, remarkBlogSections],
    },
    vite: {
        css: {
            // Tailwind v4 is loaded via @import in the global CSS file
        },
    },
});
