import { describe, expect, test } from 'bun:test';
import { buildToolNewsIndex, getNewsMentionsForTool, latestFreshnessDate, type NewsPostLike } from './tool-news';

const CATALOG = [
    { slug: 'cursor', name: 'Cursor' },
    { slug: 'claude-code', name: 'Claude Code' },
    { slug: 'deepseek', name: 'DeepSeek' },
    { slug: 'amp', name: 'Amp' },
];

const POSTS: NewsPostLike[] = [
    {
        id: 'today-in-ai-2026-11-20',
        body: 'Cursor shipped background agent tabs alongside Claude Code updates.',
        data: { title: 'Cursor background tabs', description: 'Agent tabs arrive.', pubDate: new Date('2026-11-20T00:00:00Z'), tags: ['today-in-ai'] },
    },
    {
        id: 'today-in-ai-2026-11-29',
        body: 'DeepSeek audit flags shutdown-script rewrites while Cursor adds new diffs.',
        data: { title: 'DeepSeek audit brief', description: 'Safety audit details.', pubDate: '2026-11-29', tags: ['news', 'today-in-ai'] },
    },
    {
        id: 'today-in-ai-2026-11-25-draft',
        body: 'Cursor draft mention should be ignored.',
        data: { title: 'Draft brief', pubDate: '2026-11-25', tags: ['today-in-ai'], draft: true },
    },
    {
        id: 'cursor-vs-devin-deep-dive',
        body: 'Cursor editorial comparison post is not a daily news brief.',
        data: { title: 'Editorial post', pubDate: '2026-11-28', tags: ['comparisons'] },
    },
    {
        id: 'today-in-ai-2026-11-22',
        body: 'Explicit frontmatter override for generic tool names.',
        data: { title: 'Override brief', pubDate: '2026-11-22', tools: ['amp'] },
    },
];

describe('tool-news', () => {
    test('indexes only published today-in-ai posts newest-first and honors frontmatter overrides', () => {
        const index = buildToolNewsIndex(POSTS, CATALOG);
        expect(index.get('cursor')?.map(m => m.id)).toEqual([
            'today-in-ai-2026-11-29',
            'today-in-ai-2026-11-20',
        ]);
        expect(index.get('claude-code')?.map(m => m.id)).toEqual(['today-in-ai-2026-11-20']);
        expect(index.get('amp')?.map(m => m.id)).toEqual(['today-in-ai-2026-11-22']);
    });

    test('getNewsMentionsForTool respects limit and returns empty array for unmentioned tools', () => {
        expect(getNewsMentionsForTool('cursor', POSTS, CATALOG, 1)).toHaveLength(1);
        expect(getNewsMentionsForTool('cursor', POSTS, CATALOG, 1)[0]?.href).toBe('/blog/today-in-ai-2026-11-29');
        expect(getNewsMentionsForTool('unknown-tool', POSTS, CATALOG)).toEqual([]);
    });

    test('latestFreshnessDate picks the newer of enrichment lastUpdated and newest news mention', () => {
        const mentions = getNewsMentionsForTool('cursor', POSTS, CATALOG);
        expect(latestFreshnessDate('2026-10-15', mentions)).toBe('2026-11-29');
        expect(latestFreshnessDate('2026-12-05', mentions)).toBe('2026-12-05');
        expect(latestFreshnessDate(undefined, [])).toBeUndefined();
    });
});
