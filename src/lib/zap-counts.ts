/** Normalize the /api/v1/count payload: strip the "votes:" prefix, keep positive counts, sort keys. */
export function parseZapCounts(payload: unknown): Record<string, number> {
    if (!payload || typeof payload !== 'object') return {};
    return Object.fromEntries(
        Object.entries(payload)
            .map(([key, value]) => [key.replace(/^votes:/, ''), Number(value)] as const)
            .filter(([, value]) => Number.isFinite(value) && value > 0)
            .sort(([a], [b]) => a.localeCompare(b)),
    );
}
