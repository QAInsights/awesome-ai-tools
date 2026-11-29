import { describe, expect, test } from 'bun:test';
import { attachToolUrls, formatOutreachReport, selectOutreachTargets } from './maker-outreach.js';

describe('maker-outreach CLI helpers', () => {
    const slugs = [
        { slug: 'cursor', name: 'Cursor', url: 'https://cursor.com', addedAt: '2026-06-01' },
        { slug: 'pax', name: 'Pax', url: 'https://github.com/example/pax', addedAt: '2026-11-27' },
        { slug: 'velaterm', name: 'VelaTerm', url: 'https://github.com/example/velaterm', addedAt: '2026-11-25' },
    ];

    test('selects a single tool by slug or name', () => {
        expect(selectOutreachTargets(slugs, ['cursor']).map(t => t.slug)).toEqual(['cursor']);
        expect(selectOutreachTargets(slugs, ['VelaTerm']).map(t => t.slug)).toEqual(['velaterm']);
        expect(selectOutreachTargets(slugs, ['missing'])).toEqual([]);
    });

    test('selects recently added tools within the requested day window', () => {
        const now = new Date('2026-11-28T12:00:00Z');
        expect(selectOutreachTargets(slugs, ['--recent', '7'], now).map(t => t.slug)).toEqual(['pax', 'velaterm']);
        expect(selectOutreachTargets(slugs, ['--recent', '2'], now).map(t => t.slug)).toEqual(['pax']);
    });

    test('formats outreach report with homepage, maker kit, and badge snippets', () => {
        const report = formatOutreachReport([slugs[1]]);
        expect(report).toContain('=== Pax (pax) ===');
        expect(report).toContain('Homepage/Repo: https://github.com/example/pax');
        expect(report).toContain('https://ai.dosa.dev/badge?tool=pax');
        expect(report).toContain('https://ai.dosa.dev/badge/compact.svg');
    });

    test('joins tool URLs from README.md onto slug catalog entries that omit url', () => {
        const catalogWithoutUrls = [{ slug: 'cursor', name: 'Cursor', addedAt: '2026-06-01' }];
        const readme = [
            '## AI-Native IDEs & Editors',
            '| Tool | Company / Creator | Description | Pricing |',
            '| --- | --- | --- | --- |',
            '| [Cursor](https://cursor.com) | Anysphere | AI code editor | Freemium |',
        ].join('\n');
        const enriched = attachToolUrls(catalogWithoutUrls, readme);
        expect(enriched[0].url).toBe('https://cursor.com');
        expect(formatOutreachReport(enriched)).toContain('Homepage/Repo: https://cursor.com');
    });
});
