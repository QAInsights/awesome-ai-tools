import { describe, expect, test } from 'bun:test';
import { compareHref, createSearchIndex, matchupsFor, parseVersus, searchTools } from './site-search-index.js';

const index = createSearchIndex({
    tools: [
        ['devin', 'Devin', 'AI IDEs', 'ai-ides', 'Cognition'],
        ['grok-build', 'Grok Build', 'AI IDEs', 'ai-ides', 'X'],
        ['zed', 'Zed', 'AI IDEs', 'ai-ides', 'Zed Industries'],
        ['claude-code', 'Claude Code', 'CLI Agents', 'cli-agents', 'Anthropic'],
        ['code-rabbit', 'Code Rabbit', 'Code Review', 'code-review', 'CodeRabbit'],
    ],
    pairs: [['zed', 'devin'], ['grok-build', 'devin']],
    top: ['devin', 'grok-build', 'claude-code'],
});
const slugs = tools => tools.map(tool => tool.slug);

describe('site search index', () => {
    test('ranks name prefixes above later words and company matches', () => {
        expect(slugs(searchTools(index, 'code'))).toEqual(['code-rabbit', 'claude-code']);
        expect(slugs(searchTools(index, 'anthropic'))).toEqual(['claude-code']);
        expect(searchTools(index, '  ')).toEqual([]);
    });

    test('lists curated opponents first, most zapped leading', () => {
        expect(slugs(matchupsFor(index, 'devin'))).toEqual(['grok-build', 'zed', 'claude-code']);
    });

    test('falls back to the most zapped tools when nothing is curated', () => {
        expect(slugs(matchupsFor(index, 'code-rabbit'))).toEqual(['devin', 'grok-build', 'claude-code']);
    });

    test('never offers a second listing of the same product as an opponent', () => {
        const listings = createSearchIndex({
            tools: [
                ['qodo', 'Qodo', 'Code Review', 'code-review', 'Qodo'],
                ['qodo-qodo', 'Qodo', 'QA & Testing', 'qa-testing', 'Qodo'],
                ['zed', 'Zed', 'AI IDEs', 'ai-ides', 'Zed Industries'],
            ],
            top: ['qodo-qodo', 'zed'],
        });
        expect(searchTools(listings, 'qodo', 6, 'qodo')).toEqual([]);
        expect(slugs(matchupsFor(listings, 'qodo'))).toEqual(['zed']);
    });

    test('parses "X vs Y" queries', () => {
        expect(parseVersus(index, 'Devin vs')).toMatchObject({ tool: { slug: 'devin' }, rest: '' });
        expect(parseVersus(index, 'grok versus zed')).toMatchObject({ tool: { slug: 'grok-build' }, rest: 'zed' });
        expect(parseVersus(index, 'canvas')).toBeNull();
        expect(parseVersus(index, 'nothing vs zed')).toBeNull();
    });

    test('links curated pairs in either order and falls back to the comparison tool', () => {
        expect(compareHref(index, 'devin', 'zed')).toBe('/compare/zed-vs-devin');
        expect(compareHref(index, 'zed', 'claude-code')).toBe('/compare?tools=zed,claude-code');
    });
});
