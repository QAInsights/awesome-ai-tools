import { getAnalyticsDataset } from './runtime-env';
import { runAnalyticsSql } from './analytics-query';
import { canonicalZapId, zapToolId } from '../trending';

export { zapToolId };

const DAY_MS = 86_400_000;
const WEEK_MS = 7 * DAY_MS;

export const USER_ID_PATTERN = /^[a-z]+:[A-Za-z0-9_.-]{1,64}$/;

export interface ToolLike {
    slug: string;
    name: string;
    company: string;
    category: string;
}

export interface UserZapRow {
    tool_id: string;
    timestamp: string;
}

export interface ZapDashboardTool {
    toolId: string;
    slug: string;
    name: string;
    company: string;
    category: string;
    zappedAt: string;
}

export interface ZapDashboard {
    tools: ZapDashboardTool[];
    total: number;
    last30Days: number;
    topCategory: string;
    weekly: number[];
}

export interface TrendingRow {
    tool_id: string;
    n: number | string;
}

export interface TrendingTool {
    toolId: string;
    slug: string;
    name: string;
    company: string;
    category: string;
    count: number;
}


export function buildUserZapsQuery(
    dataset: 'aat_events' | 'aat_events_staging',
    userId: string,
): string {
    if (!USER_ID_PATTERN.test(userId)) throw new Error('Invalid user id');
    return `SELECT blob5 AS tool_id, timestamp FROM ${dataset} WHERE blob1 = 'zap_cast' AND blob3 = '${userId}' AND timestamp >= NOW() - INTERVAL '90' DAY ORDER BY timestamp DESC LIMIT 500`;
}

export function buildZapDashboard(
    rows: UserZapRow[],
    tools: ToolLike[],
    now = Date.now(),
): ZapDashboard {
    const toolsById = new Map(tools.map(tool => [zapToolId(tool.company, tool.name), tool]));
    const latestByToolId = new Map<string, UserZapRow>();
    const weekly = Array.from({ length: 12 }, () => 0);

    for (const row of rows) {
        if (!row?.tool_id || !row?.timestamp) continue;
        const toolId = canonicalZapId(row.tool_id);
        const timestamp = Date.parse(row.timestamp);
        if (!Number.isFinite(timestamp)) continue;
        const ageWeeks = Math.floor((now - timestamp) / WEEK_MS);
        const weeklyIndex = 11 - ageWeeks;
        if (toolsById.has(toolId) && timestamp <= now && weeklyIndex >= 0 && weeklyIndex < weekly.length) {
            weekly[weeklyIndex] = (weekly[weeklyIndex] ?? 0) + 1;
        }
        const previous = latestByToolId.get(toolId);
        if (!previous || timestamp > Date.parse(previous.timestamp)) {
            latestByToolId.set(toolId, row);
        }
    }

    const dashboardTools = Array.from(latestByToolId.entries())
        .map(([toolId, row]) => {
            const tool = toolsById.get(toolId);
            if (!tool) return null;
            return { toolId, ...tool, zappedAt: row.timestamp };
        })
        .filter((tool): tool is ZapDashboardTool => tool !== null)
        .sort((a, b) => Date.parse(b.zappedAt) - Date.parse(a.zappedAt));

    const cutoff = now - 30 * DAY_MS;
    const categoryCounts = new Map<string, number>();
    for (const tool of dashboardTools) {
        categoryCounts.set(tool.category, (categoryCounts.get(tool.category) ?? 0) + 1);
    }
    let topCategory = '';
    let topCategoryCount = 0;
    for (const [category, count] of categoryCounts) {
        if (count > topCategoryCount) {
            topCategory = category;
            topCategoryCount = count;
        }
    }

    return {
        tools: dashboardTools,
        total: dashboardTools.length,
        last30Days: dashboardTools.filter(tool => {
            const timestamp = Date.parse(tool.zappedAt);
            return timestamp >= cutoff && timestamp <= now;
        }).length,
        topCategory,
        weekly,
    };
}

export function buildTrendingQuery(dataset: 'aat_events' | 'aat_events_staging'): string {
    return `SELECT blob5 AS tool_id, SUM(_sample_interval) AS n FROM ${dataset} WHERE blob1 = 'zap_cast' AND timestamp >= NOW() - INTERVAL '7' DAY GROUP BY tool_id ORDER BY n DESC LIMIT 50`;
}

export function buildTrending(rows: TrendingRow[], tools: ToolLike[], limit = 5): TrendingTool[] {
    const toolsById = new Map(tools.map(tool => [zapToolId(tool.company, tool.name), tool]));
    const countsById = new Map<string, number>();

    for (const row of rows) {
        const toolId = canonicalZapId(row.tool_id);
        const count = Number(row.n);
        if (!toolsById.has(toolId) || !Number.isFinite(count) || count <= 0) continue;
        countsById.set(toolId, (countsById.get(toolId) ?? 0) + count);
    }

    return Array.from(countsById, ([toolId, count]) => {
        const tool = toolsById.get(toolId)!;
        return { toolId, ...tool, count };
    })
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
        .slice(0, Math.max(0, limit));
}

export async function loadUserZaps(
    userId: string,
    tools: ToolLike[],
): Promise<{ data: ZapDashboard; error: string }> {
    try {
        const rows = await runAnalyticsSql(buildUserZapsQuery(getAnalyticsDataset(), userId));
        return { data: buildZapDashboard(rows as UserZapRow[], tools), error: '' };
    } catch (error) {
        return {
            data: buildZapDashboard([], tools),
            error: error instanceof Error ? error.message : 'Analytics unavailable',
        };
    }
}

export async function loadTrendingZaps(tools: ToolLike[]): Promise<{ data: TrendingTool[]; error: string }> {
    try {
        const rows = await runAnalyticsSql(buildTrendingQuery(getAnalyticsDataset()));
        return { data: buildTrending(rows as TrendingRow[], tools), error: '' };
    } catch (error) {
        return {
            data: [],
            error: error instanceof Error ? error.message : 'Analytics unavailable',
        };
    }
}
