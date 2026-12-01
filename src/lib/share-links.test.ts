import { describe, expect, test } from 'bun:test';
import { buildMarkdownShareLink, buildSocialShareLinks } from './share-links';

describe('share-links', () => {
    test('builds X, LinkedIn, Hacker News, and Reddit share links by default', () => {
        const links = buildSocialShareLinks({
            url: 'https://ai.dosa.dev/compare/grok-build-vs-devin?ref=compare_share',
            title: 'Grok Build vs Devin',
        });
        expect(links.map(l => l.id)).toEqual(['x', 'linkedin', 'hn', 'reddit']);
        expect(links[0]!.href).toContain('twitter.com/intent/tweet');
        expect(links[2]!.href).toContain('news.ycombinator.com/submitlink');
        expect(links[2]!.href).toContain(encodeURIComponent('https://ai.dosa.dev/compare/grok-build-vs-devin?ref=compare_share'));
    });

    test('includes Facebook when requested', () => {
        const links = buildSocialShareLinks({
            url: 'https://ai.dosa.dev/blog/post',
            title: 'Post',
            includeFacebook: true,
        });
        expect(links.map(l => l.id)).toEqual(['x', 'linkedin', 'facebook', 'hn', 'reddit']);
    });

    test('builds sanitized Markdown share link', () => {
        expect(buildMarkdownShareLink('Grok Build [IDE]', 'https://ai.dosa.dev/tools/grok-build?ref=tool_share'))
            .toBe('[Grok Build IDE](https://ai.dosa.dev/tools/grok-build?ref=tool_share)');
    });
});
