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
        const featured = buildBadgeSnippets('grok-build', 'featured');
        expect(featured.markdown).toBe('[![Featured on ai.dosa.dev](https://ai.dosa.dev/badge/featured.svg)](https://ai.dosa.dev/tools/grok-build?ref=badge)');
        expect(featured.html).toContain('width="212" height="44"');
        expect(featured.rst).toContain('.. image:: https://ai.dosa.dev/badge/featured.svg');
        expect(featured.rst).toContain(':target: https://ai.dosa.dev/tools/grok-build?ref=badge');

        const compact = buildBadgeSnippets('grok-build', 'compact');
        expect(compact.markdown).toBe('[![Featured on ai.dosa.dev](https://ai.dosa.dev/badge/compact.svg)](https://ai.dosa.dev/tools/grok-build?ref=badge)');
        expect(compact.html).toContain('width="168" height="28"');
    });

    test('builds directory default snippets when slug is empty', () => {
        const home = buildBadgeSnippets('');
        expect(home.link).toBe('https://ai.dosa.dev/?ref=badge');
        expect(buildBadgeShareUrl('')).toBe('https://ai.dosa.dev/badge');
        expect(buildBadgeShareUrl('grok-build')).toBe('https://ai.dosa.dev/badge?tool=grok-build');
    });

    test('builds Maker Share Kit with OG card, social URLs, and listing update issue link', () => {
        const kit = buildMakerShareKit({ name: 'Grok Build', slug: 'grok-build' });
        expect(kit.toolUrl).toBe('https://ai.dosa.dev/tools/grok-build');
        expect(kit.ogImageUrl).toBe('https://ai.dosa.dev/images/og/grok-build.png');
        expect(kit.badgePageUrl).toBe('https://ai.dosa.dev/badge?tool=grok-build');
        expect(kit.xUrl).toContain('twitter.com/intent/tweet');
        expect(kit.linkedInUrl).toContain('linkedin.com/feed');
        expect(kit.updateIssueUrl).toContain('github.com/QAInsights/awesome-ai-tools/issues/new');
        expect(kit.updateIssueUrl).not.toContain('labels=');
    });

    test('builds complete outreach message with compact + featured badges and kit links', () => {
        const msg = buildMakerOutreachMessage({ name: 'Grok Build', slug: 'grok-build' });
        expect(msg).toContain('https://ai.dosa.dev/tools/grok-build');
        expect(msg).toContain('https://ai.dosa.dev/badge/compact.svg');
        expect(msg).toContain('https://ai.dosa.dev/badge/featured.svg');
        expect(msg).toContain('https://ai.dosa.dev/badge?tool=grok-build');
        expect(msg).toContain('https://ai.dosa.dev/images/og/grok-build.png');
        expect(buildClaimUpdateUrl({ name: 'Grok Build', slug: 'grok-build' })).toContain('Update+listing');
    });
});
