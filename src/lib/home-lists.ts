/** Build-time tool lists for the home page tabs and the site search index. */
import zapCountsJson from '../../data/zap-counts.json';
import { getDropDays, formatDropDateShort } from './drops';
import { getAllTools, type Tool } from './tools';
import { zapToolId } from './trending';
import { getLatestTrendingSnapshot } from './trending-data';

export const HOME_LIST_SIZE = 10;

export interface HomeEntry {
    tool: Tool;
    /** Headline figure shown on the right, e.g. "+6.8k" or "Dec 26". */
    metric: string;
    /** Unit under the figure, e.g. "stars" or "added". */
    unit: 'zaps' | 'stars' | 'rank' | 'added';
}

const zapCounts = zapCountsJson as Record<string, number>;

export function getMostZapped(limit = HOME_LIST_SIZE): HomeEntry[] {
    return getAllTools()
        .map(tool => ({ tool, zaps: zapCounts[zapToolId(tool.company, tool.name)] ?? 0 }))
        .sort((a, b) => b.zaps - a.zaps)
        .slice(0, limit)
        .map(({ tool, zaps }) => ({ tool, metric: String(zaps), unit: 'zaps' }));
}

export function getTrendingNow(limit = HOME_LIST_SIZE): HomeEntry[] {
    const bySlug = new Map(getAllTools().map(tool => [tool.slug, tool]));
    return (getLatestTrendingSnapshot()?.entries ?? [])
        .flatMap(entry => {
            const tool = bySlug.get(entry.slug);
            if (!tool) return [];
            const stars = entry.starGrowth ?? 0;
            return [stars > 0
                ? { tool, metric: `+${formatCompact(stars)}`, unit: 'stars' as const }
                : { tool, metric: `#${entry.rank}`, unit: 'rank' as const }];
        })
        .slice(0, limit);
}

export function getNewest(limit = HOME_LIST_SIZE): HomeEntry[] {
    return getDropDays()
        .flatMap(day => day.tools.map(tool => ({ tool, metric: formatDropDateShort(day.date), unit: 'added' as const })))
        .slice(0, limit);
}

export function formatCompact(value: number): string {
    return value < 1000 ? String(value) : `${(value / 1000).toFixed(1).replace(/\.0$/, '')}k`;
}
