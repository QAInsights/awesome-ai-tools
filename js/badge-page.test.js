import { describe, expect, test } from 'bun:test';
import {
    buildBadgeShareUrl,
    buildSnippets,
    filterToolOptions,
    resolveNextSelectedSlug,
    resolvePreselectedSlug,
    shouldCompleteBadgeStep,
} from './badge-page.js';

describe('buildSnippets', () => {
    test('builds directory snippets', () => {
        expect(buildSnippets('')).toEqual({
            markdown: '[![Featured on ai.dosa.dev](https://ai.dosa.dev/badge/featured.svg)](https://ai.dosa.dev/?ref=badge)',
            html: '<a href="https://ai.dosa.dev/?ref=badge" target="_blank" rel="noopener"><img src="https://ai.dosa.dev/badge/featured.svg" alt="Featured on ai.dosa.dev" width="212" height="44"></a>',
            rst: '.. image:: https://ai.dosa.dev/badge/featured.svg\n   :target: https://ai.dosa.dev/?ref=badge\n   :alt: Featured on ai.dosa.dev',
        });
    });

    test('builds tool snippets across badge variants', () => {
        expect(buildSnippets('grok-build')).toEqual({
            markdown: '[![Featured on ai.dosa.dev](https://ai.dosa.dev/badge/featured.svg)](https://ai.dosa.dev/tools/grok-build?ref=badge)',
            html: '<a href="https://ai.dosa.dev/tools/grok-build?ref=badge" target="_blank" rel="noopener"><img src="https://ai.dosa.dev/badge/featured.svg" alt="Featured on ai.dosa.dev" width="212" height="44"></a>',
            rst: '.. image:: https://ai.dosa.dev/badge/featured.svg\n   :target: https://ai.dosa.dev/tools/grok-build?ref=badge\n   :alt: Featured on ai.dosa.dev',
        });
        expect(buildSnippets('grok-build', 'compact').markdown).toBe(
            '[![Featured on ai.dosa.dev](https://ai.dosa.dev/badge/compact.svg)](https://ai.dosa.dev/tools/grok-build?ref=badge)',
        );
        expect(buildSnippets('grok-build', 'light').html).toContain('/badge/featured-light.svg');
    });
});

describe('resolvePreselectedSlug', () => {
    const available = ['', 'grok-build', 'devin'];

    test('returns the tool slug when it is a select option', () => {
        expect(resolvePreselectedSlug('?tool=cursor', available)).toBe('grok-build');
        expect(resolvePreselectedSlug('?foo=1&tool=devin', available)).toBe('devin');
    });

    test('returns empty when missing or not an option', () => {
        expect(resolvePreselectedSlug('', available)).toBe('');
        expect(resolvePreselectedSlug('?tool=', available)).toBe('');
        expect(resolvePreselectedSlug('?tool=unknown-tool', available)).toBe('');
    });
});

describe('buildBadgeShareUrl', () => {
    test('builds root or tool-specific badge URL', () => {
        expect(buildBadgeShareUrl('')).toBe('https://ai.dosa.dev/badge');
        expect(buildBadgeShareUrl('grok-build')).toBe('https://ai.dosa.dev/badge?tool=grok-build');
    });
});

describe('filterToolOptions', () => {
    const options = [
        { value: '', label: 'Directory home (ai.dosa.dev)' },
        { value: 'grok-build', label: 'Grok Build (X)' },
        { value: 'claude-code', label: 'Claude Code (Anthropic)' },
    ];

    test('matches by tool name, company, or slug while preserving the default option', () => {
        expect(filterToolOptions(options, '')).toHaveLength(3);
        expect(filterToolOptions(options, 'anthropic').map(o => o.value)).toEqual(['', 'claude-code']);
        expect(filterToolOptions(options, 'grok-build').map(o => o.value)).toEqual(['', 'grok-build']);
    });
});

describe('resolveNextSelectedSlug', () => {
    const singleMatch = [
        { value: '', label: 'Directory home (ai.dosa.dev)' },
        { value: 'grok-build', label: 'Grok Build (X)' },
    ];
    const multiMatch = [
        { value: '', label: 'Directory home (ai.dosa.dev)' },
        { value: 'grok-build', label: 'Grok Build (X)' },
        { value: 'claude-code', label: 'Claude Code (Anthropic)' },
    ];

    test('auto-selects a single tool match even when starting from the default directory option', () => {
        expect(resolveNextSelectedSlug('', singleMatch)).toBe('grok-build');
    });

    test('keeps an explicit tool selection when still present in filtered results', () => {
        expect(resolveNextSelectedSlug('claude-code', multiMatch)).toBe('claude-code');
    });

    test('falls back to directory default when multiple matches exist and previous selection is filtered out', () => {
        expect(resolveNextSelectedSlug('devin', multiMatch)).toBe('');
    });
});

describe('shouldCompleteBadgeStep', () => {
    test('completes onboarding only for badge snippets, not direct link or launch copy', () => {
        expect(shouldCompleteBadgeStep('badgeMd')).toBe(true);
        expect(shouldCompleteBadgeStep('badgeHtml')).toBe(true);
        expect(shouldCompleteBadgeStep('badgeRst')).toBe(true);
        expect(shouldCompleteBadgeStep('badgeDirectLink')).toBe(false);
        expect(shouldCompleteBadgeStep('badgeLaunchCopy')).toBe(false);
    });
});
