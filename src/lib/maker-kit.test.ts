import { describe, expect, test } from 'bun:test';
import {
    BADGE_VARIANTS,
    buildBadgeShareUrl,
    buildBadgeSnippets,
    buildClaimUpdateUrl,
    buildMakerOutreachMessage,
    buildMakerShareKit,
    getBadgeVariant,
} from './maker-kit.js';

describe('maker-kit', () => {
    test('resolves known badge variants and falls back to featured', () => {
        expect(getBadgeVariant('featured').path).toBe('/badge/featured.svg');
        expect(getBadgeVariant('light').path).toBe('/badge/featured-light.svg');
        expect(getBadgeVariant('compact').height).toBe(28);
        expect(getBadgeVariant('unknown')).toEqual(BADGE_VARIANTS.featured);
    });

    test('builds Markdown, HTML, and reStructuredText snippets per variant', () => {
        const featured = buildBadgeSnippets('cursor', 'featured');
        expect(featured.markdown).toBe('[![Featured on ai.dosa.dev](https://ai.dosa.dev/badge/featured.svg)](https://ai.dosa.dev/tools/cursor?ref=badge)');
        expect(featured.html).toContain('width="212" height="44"');
        expect(featured.rst).toContain('.. image:: https://ai.dosa.dev/badge/featured.svg');
        expect(featured.rst).toContain(':target: https://ai.dosa.dev/tools/cursor?ref=badge');

        const compact = buildBadgeSnippets('cursor', 'compact');
        expect(compact.markdown).toBe('[![Featured on ai.dosa.dev](https://ai.dosa.dev/badge/compact.svg)](https://ai.dosa.dev/tools/cursor?ref=badge)');
        expect(compact.html).toContain('width="168" height="28"');
    });

    test('builds directory default snippets when slug is empty', () => {
        const home = buildBadgeSnippets('');
        expect(home.link).toBe('https://ai.dosa.dev/?ref=badge');
        expect(buildBadgeShareUrl('')).toBe('https://ai.dosa.dev/badge');
        expect(buildBadgeShareUrl('cursor')).toBe('https://ai.dosa.dev/badge?tool=cursor');
    });

    test('builds default inline embeds with a followable link to the tool listing', () => {
        const { markdown, html } = buildBadgeSnippets('ai-badger');
        const link = 'https://ai.dosa.dev/tools/ai-badger?ref=badge';
        const image = 'https://ai.dosa.dev/badge/featured.svg';
        expect(markdown).toBe(`[![Featured on ai.dosa.dev](${image})](${link})`);
        expect(html).toBe(`<a href="${link}" target="_blank" rel="noopener"><img src="${image}" alt="Featured on ai.dosa.dev" width="212" height="44"></a>`);
    });

    test('builds Maker Share Kit with OG card, social URLs, and listing update issue link', () => {
        const kit = buildMakerShareKit({ name: 'Cursor', slug: 'cursor' });
        expect(kit.toolUrl).toBe('https://ai.dosa.dev/tools/cursor');
        expect(kit.ogImageUrl).toBe('https://ai.dosa.dev/images/og/cursor.png');
        expect(kit.badgePageUrl).toBe('https://ai.dosa.dev/badge?tool=cursor');
        expect(kit.xUrl).toContain('twitter.com/intent/tweet');
        expect(kit.linkedInUrl).toContain('linkedin.com/feed');
        expect(kit.updateIssueUrl).toContain('github.com/QAInsights/awesome-ai-tools/issues/new');
        expect(kit.updateIssueUrl).not.toContain('labels=');
    });

    test('builds complete outreach message with compact + featured badges and kit links', () => {
        const msg = buildMakerOutreachMessage({ name: 'Cursor', slug: 'cursor' });
        expect(msg).toContain('https://ai.dosa.dev/tools/cursor');
        expect(msg).toContain('https://ai.dosa.dev/badge/compact.svg');
        expect(msg).toContain('https://ai.dosa.dev/badge/featured.svg');
        expect(msg).toContain('https://ai.dosa.dev/badge?tool=cursor');
        expect(msg).toContain('https://ai.dosa.dev/images/og/cursor.png');
        expect(buildClaimUpdateUrl({ name: 'Cursor', slug: 'cursor' })).toContain('Update+listing');
    });
});
