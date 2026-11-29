/**
 * Generates ready-to-send Maker Outreach & Backlink Kits for catalog tools.
 *
 * Usage:
 *   bun run maker:kit <slug>
 *   bun run maker:kit --recent [days=7]
 */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseMarkdown, slugify } from '../js/parser.js';
import { buildMakerOutreachMessage, buildMakerShareKit } from '../src/lib/maker-kit.js';

export function attachToolUrls(entries, readmeMarkdown) {
    const parsed = parseMarkdown(readmeMarkdown);
    const urlBySlug = new Map();
    for (const tool of parsed) {
        const slug = tool.slug || slugify(tool.name ?? '');
        if (slug && tool.url) urlBySlug.set(slug, tool.url);
    }
    return entries.map(entry => ({
        ...entry,
        url: entry.url || urlBySlug.get(entry.slug) || '',
    }));
}

export function selectOutreachTargets(slugs, args, now = new Date()) {
    const recentIdx = args.indexOf('--recent');
    if (recentIdx !== -1) {
        const rawDays = Number.parseInt(args[recentIdx + 1] ?? '7', 10);
        const days = Number.isFinite(rawDays) && rawDays > 0 ? rawDays : 7;
        const cutoffMs = now.getTime() - days * 24 * 60 * 60 * 1000;
        return slugs
            .filter(entry => entry.addedAt && !Number.isNaN(Date.parse(entry.addedAt)) && Date.parse(entry.addedAt) >= cutoffMs)
            .sort((a, b) => Date.parse(b.addedAt) - Date.parse(a.addedAt));
    }
    const query = (args[0] ?? '').trim().toLowerCase();
    if (!query) return [];
    const exact = slugs.find(entry => entry.slug?.toLowerCase() === query || entry.name?.toLowerCase() === query);
    return exact ? [exact] : [];
}

export function formatOutreachReport(entries) {
    return entries
        .map(entry => {
            const kit = buildMakerShareKit({ name: entry.name, slug: entry.slug });
            const header = [
                `=== ${entry.name} (${entry.slug}) ===`,
                entry.url ? `Homepage/Repo: ${entry.url}` : null,
                `Maker Kit:     ${kit.badgePageUrl}`,
                `OG Card:       ${kit.ogImageUrl}`,
                '',
            ].filter(line => line !== null).join('\n');
            return `${header}${buildMakerOutreachMessage({ name: entry.name, slug: entry.slug })}`;
        })
        .join('\n\n---\n\n');
}

function main() {
    const args = process.argv.slice(2);
    if (!args.length) {
        console.error('Usage: bun run maker:kit <slug> | bun run maker:kit --recent [days]');
        process.exit(1);
    }
    const slugs = JSON.parse(readFileSync('data/slugs.json', 'utf8'));
    const targets = selectOutreachTargets(slugs, args);
    if (!targets.length) {
        console.error('No matching tools found.');
        process.exit(1);
    }
    let readme = '';
    try {
        readme = readFileSync('README.md', 'utf8');
    } catch { /* README optional */ }
    const enriched = readme ? attachToolUrls(targets, readme) : targets;
    console.log(formatOutreachReport(enriched));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    main();
}
