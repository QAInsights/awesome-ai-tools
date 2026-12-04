import { readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { getComparisons, type Comparison } from '../src/lib/compare';
import { generateCandidates, pairKey } from '../src/lib/compare-candidates';
import { getAllTools, type Tool } from '../src/lib/tools';

const WINDOW_DAYS = 60;
const MIN_SESSIONS = 5;
const ROW_LIMIT = 500;
const PICKS_PATH = 'data/alternatives-picks.json';
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const QUERY = `SELECT extract(properties.$session_entry_pathname, '^/tools/([^/]+)/alternatives') AS src,
       extract(properties.$pathname, '^/tools/([^/]+)/?$') AS dst,
       count(DISTINCT $session_id) AS sessions
FROM events
WHERE event='$pageview'
  AND timestamp > now() - INTERVAL ${WINDOW_DAYS} DAY
  AND properties.$session_entry_pathname LIKE '/tools/%/alternatives%'
  AND properties.$pathname LIKE '/tools/%'
  AND src != '' AND dst != '' AND dst != src
GROUP BY src, dst
HAVING sessions >= ${MIN_SESSIONS}
ORDER BY sessions DESC
LIMIT ${ROW_LIMIT}`;

interface Row {
    src: string;
    dst: string;
    sessions: number;
}

interface PicksSnapshot {
    generatedAt: string;
    source: string;
    picks: Record<string, Record<string, number>>;
}

export function parseRows(raw: unknown): Row[] {
    if (!Array.isArray(raw)) throw new Error('Expected a PostHog results array of [src, dst, sessions] rows.');
    const byDirection = new Map<string, Row>();
    for (const entry of raw) {
        if (!Array.isArray(entry) || entry.length !== 3) throw new Error('Expected a [src, dst, sessions] result row.');
        const [src, dst, count] = entry;
        const sessions = typeof count === 'string' && /^\d+$/.test(count) ? Number(count) : count;
        if (typeof src !== 'string' || typeof dst !== 'string' || typeof sessions !== 'number' || !Number.isSafeInteger(sessions)) {
            throw new Error('Unexpected types in PostHog [src, dst, sessions] row.');
        }
        if (!SLUG.test(src) || !SLUG.test(dst) || src === dst || sessions < MIN_SESSIONS) continue;
        const key = `${src}/${dst}`;
        if ((byDirection.get(key)?.sessions ?? 0) < sessions) byDirection.set(key, { src, dst, sessions });
    }
    return [...byDirection.values()].sort((a, b) => b.sessions - a.sessions || a.src.localeCompare(b.src) || a.dst.localeCompare(b.dst));
}

export function buildPicks(rows: Row[], generatedAt: string): PicksSnapshot {
    const bySource = new Map<string, Map<string, number>>();
    for (const { src, dst, sessions } of rows) {
        const destinations = bySource.get(src) ?? new Map();
        destinations.set(dst, sessions);
        bySource.set(src, destinations);
    }
    return {
        generatedAt,
        source: `PostHog, last ${WINDOW_DAYS} days: sessions that landed on /tools/{source}/alternatives and then viewed /tools/{destination}; only pairs with at least ${MIN_SESSIONS} sessions.`,
        picks: Object.fromEntries([...bySource].sort(([a], [b]) => a.localeCompare(b))
            .map(([src, destinations]) => [src, Object.fromEntries(destinations)])),
    };
}

export function samePickSignal(a: PicksSnapshot, b: PicksSnapshot): boolean {
    if (a.source !== b.source || Object.keys(a.picks).length !== Object.keys(b.picks).length) return false;
    return Object.entries(a.picks).every(([src, picks]) => {
        const other = Object.hasOwn(b.picks, src) ? b.picks[src] : undefined;
        return other && Object.keys(picks).length === Object.keys(other).length
            && Object.entries(picks).every(([dst, sessions]) => other[dst] === sessions);
    });
}

export function proposePairs(rows: Row[], tools: Tool[], existing: Comparison[], redirects: ReadonlySet<string>) {
    const strongest = new Map<string, Row>();
    for (const row of rows) {
        const key = pairKey(row.src, row.dst);
        if ((strongest.get(key)?.sessions ?? 0) < row.sessions) strongest.set(key, row);
    }
    const reservedSlugs = new Set([...redirects].flatMap(path => path.match(/^\/tools\/([^/]+)$/)?.[1] ?? []));
    const priorityPairs: [string, string][] = [...strongest.values()]
        .sort((a, b) => b.sessions - a.sessions || pairKey(a.src, a.dst).localeCompare(pairKey(b.src, b.dst)))
        .map(({ src, dst }) => [src, dst]);

    return generateCandidates(tools, existing, {}, { priorityPairs, reservedSlugs }).flatMap(candidate => {
        const { a, b, slug, group } = candidate;
        const evidence = strongest.get(pairKey(a, b));
        if (!evidence || redirects.has(`/compare/${slug}`) || redirects.has(`/compare/${b}-vs-${a}`)) return [];
        return [{ comparison: { slug, a, b, group }, evidence }];
    });
}

export function proposalMarkdown(proposals: ReturnType<typeof proposePairs>): string {
    const lines = [
        '## Weekly comparison proposals',
        '',
        'This PR only refreshes `data/alternatives-picks.json`. It does not publish comparison pages. Add a pair in a separate change only after nkn approves it.',
        '',
    ];
    if (!proposals.length) lines.push('No eligible new pairs this week.');
    for (const { comparison, evidence } of proposals) {
        lines.push(`- [ ] **${comparison.a} vs ${comparison.b}** — ${evidence.sessions} sessions (${evidence.src} → ${evidence.dst}); canonical: \`${comparison.slug}\`.`,
            `  \`{ "slug": ${JSON.stringify(comparison.slug)}, "a": ${JSON.stringify(comparison.a)}, "b": ${JSON.stringify(comparison.b)}, "group": ${JSON.stringify(comparison.group)} },\``);
    }
    return lines.join('\n');
}

async function fetchRows(): Promise<unknown> {
    const { POSTHOG_PERSONAL_API_KEY: apiKey, POSTHOG_PROJECT_ID: projectId } = process.env;
    const missing = Object.entries({ POSTHOG_PERSONAL_API_KEY: apiKey, POSTHOG_PROJECT_ID: projectId })
        .filter(([, value]) => !value?.trim()).map(([key]) => key);
    if (missing.length) throw new Error(`Missing required PostHog configuration: ${missing.join(', ')}. Use --from-file to run without credentials.`);
    const host = process.env.POSTHOG_HOST?.trim() || 'https://us.posthog.com';
    const url = new URL(`/api/projects/${encodeURIComponent(projectId!.trim())}/query/`, host);
    const response = await fetch(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey!.trim()}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: { kind: 'HogQLQuery', query: QUERY } }),
        signal: AbortSignal.timeout(90_000),
    });
    if (!response.ok) throw new Error(`PostHog query failed (HTTP ${response.status}). Check the host, project ID, and API key permissions.`);
    return (await response.json() as { results?: unknown })?.results;
}

async function main() {
    const { values } = parseArgs({
        options: {
            'dry-run': { type: 'boolean' },
            'from-file': { type: 'string' },
            'previous-picks': { type: 'string' },
        },
    });
    const rows = parseRows(values['from-file'] ? JSON.parse(await readFile(values['from-file'], 'utf8')) : await fetchRows());
    const snapshot = buildPicks(rows, new Date().toISOString().slice(0, 10));
    const redirects = new Set((await readFile('public/_redirects', 'utf8')).split(/\r?\n/)
        .map(line => line.trim().split(/\s+/, 1)[0] ?? ''));
    const markdown = proposalMarkdown(proposePairs(rows, getAllTools(), getComparisons(), redirects));

    if (!values['dry-run']) {
        const current: PicksSnapshot = JSON.parse(await readFile(PICKS_PATH, 'utf8'));
        if (!samePickSignal(snapshot, current)) {
            const previous: PicksSnapshot | undefined = values['previous-picks']
                ? JSON.parse(await readFile(values['previous-picks'], 'utf8')) : undefined;
            if (previous && samePickSignal(snapshot, previous)) snapshot.generatedAt = previous.generatedAt;
            await writeFile(PICKS_PATH, JSON.stringify(snapshot, null, 2) + '\n');
        }
    }
    console.log(markdown);
}

if (import.meta.main) {
    main().catch(error => {
        console.error(error instanceof Error ? error.message : String(error));
        process.exitCode = 1;
    });
}
