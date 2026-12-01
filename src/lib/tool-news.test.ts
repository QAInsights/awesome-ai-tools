import { describe, expect, test } from 'bun:test';
import { buildToolNewsIndex, getNewsMentionsForTool, latestFreshnessDate, type NewsPostLike } from './tool-news';

const CATALOG = [
    { slug: 'grok-build', name: 'Grok Build' },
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
        expect(index.get('grok-build')?.map(m => m.id)).toEqual([
            'today-in-ai-2026-11-29',
            'today-in-ai-2026-11-20',
        ]);
        expect(index.get('claude-code')?.map(m => m.id)).toEqual(['today-in-ai-2026-11-20']);
        expect(index.get('amp')?.map(m => m.id)).toEqual(['today-in-ai-2026-11-22']);
    });

    test('getNewsMentionsForTool respects limit and returns empty array for unmentioned tools', () => {
        expect(getNewsMentionsForTool('grok-build', POSTS, CATALOG, 1)).toHaveLength(1);
        expect(getNewsMentionsForTool('grok-build', POSTS, CATALOG, 1)[0]?.href).toBe('/blog/today-in-ai-2026-11-29');
        expect(getNewsMentionsForTool('unknown-tool', POSTS, CATALOG)).toEqual([]);
    });

    test('credits all matched tools beyond the 6-card display cap and invalidates cache on same-ID edits', () => {
        const manyCatalog = [
            { slug: 'aider', name: 'Aider' },
            { slug: 'grok-build', name: 'Grok Build' },
            { slug: 'claude', name: 'Claude' },
            { slug: 'cline', name: 'Cline' },
            { slug: 'deepseek', name: 'DeepSeek' },
            { slug: 'devin', name: 'Devin' },
            { slug: 'gemini', name: 'Gemini' },
            { slug: 'replit', name: 'Replit' },
        ];
        const postV1: NewsPostLike[] = [{
            id: 'today-in-ai-2026-11-30',
            body: 'Aider, Cursor, Claude, Cline, DeepSeek, Devin, Gemini, and Replit all shipped updates.',
            data: { title: 'Eight-tool brief v1', pubDate: '2026-11-30', tags: ['today-in-ai'] },
        }];
        expect(getNewsMentionsForTool('replit', postV1, manyCatalog)[0]?.title).toBe('Eight-tool brief v1');

        const postV2: NewsPostLike[] = [{
            ...postV1[0]!,
            data: { ...postV1[0]!.data, title: 'Eight-tool brief v2' },
        }];
        expect(getNewsMentionsForTool('replit', postV2, manyCatalog)[0]?.title).toBe('Eight-tool brief v2');
    });

    test('latestFreshnessDate picks the newer of enrichment lastUpdated and newest news mention', () => {
        const mentions = getNewsMentionsForTool('grok-build', POSTS, CATALOG);
        expect(latestFreshnessDate('2026-10-15', mentions)).toBe('2026-11-29');
        expect(latestFreshnessDate('2026-12-05', mentions)).toBe('2026-12-05');
        expect(latestFreshnessDate(undefined, [])).toBeUndefined();
    });
});
