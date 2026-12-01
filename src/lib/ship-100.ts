import data from '../data/ship-100.json';

const SITE = 'https://ai.dosa.dev';
export const SHIP_SCORE_FORMULA = 'Ship Score = (0.50 × Reach + 0.30 × Commitment + 0.20 × Momentum) × Evidence factor';

export type ShipTier = 10 | 50;

export function formatShipDataDate(): string {
    return new Date(`${data.dataAsOf}T00:00:00Z`).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
    });
}

export function ship100ItemListJsonLd(tier: ShipTier): string {
    return JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        name: `Ship ${tier} by ai.dosa.dev`,
        itemListOrder: 'https://schema.org/ItemListOrderAscending',
        numberOfItems: tier,
        itemListElement: data.entries.slice(0, tier).map(entry => ({
            '@type': 'ListItem',
            position: entry.rank,
            name: entry.name,
            url: `${SITE}/tools/${entry.slug}`,
        })),
    });
}

const tableCell = (value: string | number) => String(value).replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();

export function ship100Markdown(tier: ShipTier): string {
    const entries = data.entries.slice(0, tier);
    const lines = [
        `# Ship ${tier} | ${data.edition} edition`,
        '',
        `Data as of ${formatShipDataDate()}.`,
        '',
        SHIP_SCORE_FORMULA,
        '',
        '| Rank | Tool | Company | Score | Reach | Commitment | Momentum |',
        '|---:|---|---|---:|---:|---:|---:|',
    ];

    for (const entry of entries) {
        lines.push(`| ${entry.rank} | [${tableCell(entry.name)}](${SITE}/tools/${entry.slug}) | ${tableCell(entry.company)} | ${entry.score.toFixed(1)} | ${entry.reach} | ${entry.commitment} | ${entry.momentum} |`);
    }

    lines.push('', '## Limits', '');
    lines.push(...data.limits.map(limit => `- ${limit}`));
    lines.push('', '## Sources', '');
    lines.push(...data.sources.map(source => `- ${source}`));
    lines.push('');
    return lines.join('\n');
}
