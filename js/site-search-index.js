/**
 * Search index shared by the site menu (NavIsland.astro) and the home page
 * compare picker. Data comes from /data/nav-search.json.
 */
const VERSUS = /^(.+?)\s+(?:vs\.?|versus)(?:\s+(.*))?$/i;

const pairKey = (a, b) => [a, b].sort().join('|');

export function createSearchIndex({ tools = [], pairs = [], top = [] } = {}) {
    const list = tools.map(([slug, name, category, categorySlug, company]) => ({ slug, name, category, categorySlug, company }));
    const matchups = new Map();
    const curated = new Map();
    for (const [a, b] of pairs) {
        curated.set(pairKey(a, b), `/compare/${a}-vs-${b}`);
        for (const [from, to] of [[a, b], [b, a]]) matchups.set(from, [...(matchups.get(from) ?? []), to]);
    }
    return { tools: list, bySlug: new Map(list.map(tool => [tool.slug, tool])), matchups, curated, top };
}

let pending;
export function loadSearchIndex(fetchIndex = () => fetch('/data/nav-search.json')) {
    pending ??= Promise.resolve().then(fetchIndex).then(async response => {
        if (!response.ok) throw new Error('Unable to load the search index');
        return createSearchIndex(await response.json());
    }).catch(error => {
        pending = undefined;
        throw error;
    });
    return pending;
}

/** A product listed in two categories has two slugs but one name and company. */
const isSameProduct = (a, b) => Boolean(a && b) && a.name === b.name && a.company === b.company;

/** 0 exact, 1 prefix, 2 word start, 3 anywhere, -1 no match. */
export function matchRank(text, query) {
    const value = text.toLowerCase();
    if (value === query) return 0;
    if (value.startsWith(query)) return 1;
    if (value.includes(` ${query}`)) return 2;
    return value.includes(query) ? 3 : -1;
}

export function searchTools(index, query, limit = 6, exclude = '') {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const excluded = index.bySlug.get(exclude);
    return index.tools
        .filter(tool => !isSameProduct(tool, excluded))
        .map(tool => {
            const name = matchRank(tool.name, q);
            return { tool, rank: name >= 0 ? name : matchRank(tool.company, q) >= 0 ? 4 : -1 };
        })
        .filter(entry => entry.rank >= 0)
        .sort((a, b) => a.rank - b.rank)
        .slice(0, limit)
        .map(entry => entry.tool);
}

/** Opponents for a tool: curated matchups first (most zapped leading), then the most zapped tools. */
export function matchupsFor(index, slug, limit = 6) {
    const rank = value => {
        const position = index.top.indexOf(value);
        return position === -1 ? index.top.length : position;
    };
    const curated = [...(index.matchups.get(slug) ?? [])].sort((a, b) => rank(a) - rank(b));
    return [...new Set([...curated, ...index.top])]
        .map(value => index.bySlug.get(value))
        .filter(tool => tool && !isSameProduct(tool, index.bySlug.get(slug)))
        .slice(0, limit);
}

export function parseVersus(index, query) {
    const match = VERSUS.exec(query.trim());
    if (!match) return null;
    const name = match[1].toLowerCase();
    const tool = index.tools.find(entry => entry.name.toLowerCase() === name) ?? searchTools(index, name, 1)[0];
    return tool ? { tool, rest: (match[2] ?? '').trim() } : null;
}

export function compareHref(index, a, b) {
    return index.curated.get(pairKey(a, b)) ?? `/compare?tools=${encodeURIComponent(a)},${encodeURIComponent(b)}`;
}
