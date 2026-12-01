import { describe, expect, test } from 'bun:test';

import { buildBadgeComment, resolveToolSlug } from './badge-comment.js';

describe('buildBadgeComment', () => {
    test('includes the tool page link, compact + featured snippets, social share links, and maker kit link', () => {
        const body = buildBadgeComment({ name: 'Grok Build', slug: 'grok-build' });

        expect(body).toContain('**Grok Build** has been approved');
        expect(body).toContain('https://ai.dosa.dev/tools/grok-build once the PR merges');
        expect(body).toContain('[![Featured on ai.dosa.dev](https://ai.dosa.dev/badge/compact.svg)](https://ai.dosa.dev/tools/grok-build?ref=badge)');
        expect(body).toContain('[![Featured on ai.dosa.dev](https://ai.dosa.dev/badge/featured.svg)](https://ai.dosa.dev/tools/grok-build?ref=badge)');
        expect(body).toContain('<a href="https://ai.dosa.dev/tools/grok-build?ref=badge"');
        expect(body).toContain('https://ai.dosa.dev/badge?tool=grok-build');
        expect(body).toContain('https://ai.dosa.dev/images/og/grok-build.png');
        expect(body).toContain('Post on X');
        expect(body).toContain('Share on LinkedIn');
    });
});

describe('resolveToolSlug', () => {
    const slugs = [
        { slug: 'grok-build', name: 'Grok Build' },
        { slug: 'claude-code', name: 'Claude Code' },
    ];

    test('matches the slug catalog by name case-insensitively', () => {
        expect(resolveToolSlug('grok-build', slugs)).toBe('grok-build');
        expect(resolveToolSlug('CLAUDE CODE', slugs)).toBe('claude-code');
    });

    test('falls back to slugifying the submitted name', () => {
        expect(resolveToolSlug('Acme Dev!', slugs)).toBe('acme-dev');
    });
});
