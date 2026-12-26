import { expect, test } from 'bun:test';
import { formatCompact, getMostZapped, getNewest, getTrendingNow, HOME_LIST_SIZE } from './home-lists';
import { parseZapCounts } from './zap-counts';

test('every home tab lists ten different tools', () => {
    for (const entries of [getMostZapped(), getTrendingNow(), getNewest()]) {
        expect(entries).toHaveLength(HOME_LIST_SIZE);
        expect(new Set(entries.map(entry => entry.tool.slug)).size).toBe(HOME_LIST_SIZE);
    }
});

test('formats star growth compactly', () => {
    expect([999, 1000, 6766].map(formatCompact)).toEqual(['999', '1k', '6.8k']);
});

test('normalizes the public zap count payload', () => {
    expect(parseZapCounts({ 'votes:b-b': '2', 'votes:a-a': 1, 'votes:c-c': 0, 'votes:d-d': 'x' })).toEqual({ 'a-a': 1, 'b-b': 2 });
    expect(parseZapCounts(null)).toEqual({});
});
