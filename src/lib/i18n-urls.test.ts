import { describe, expect, test } from 'bun:test';
import { buildI18nAlternates, localizedCanonical, localizedHref } from './i18n-urls';

describe('i18n-urls', () => {
    test('avoids trailing slash on /zh home while keeping / on English home', () => {
        expect(localizedHref('en', '/')).toBe('/');
        expect(localizedHref('zh', '/')).toBe('/zh');
        expect(localizedCanonical('en', '/')).toBe('https://ai.dosa.dev/');
        expect(localizedCanonical('zh', '/')).toBe('https://ai.dosa.dev/zh');
    });

    test('normalizes nested paths without trailing slashes', () => {
        expect(localizedHref('en', '/tools/grok-build/')).toBe('/tools/grok-build');
        expect(localizedHref('zh', '/tools/grok-build/')).toBe('/zh/tools/grok-build');
        expect(localizedCanonical('zh', '/category/ai-ides')).toBe('https://ai.dosa.dev/zh/category/ai-ides');
    });

    test('builds reciprocal en, zh-Hans, and x-default hreflang alternates', () => {
        expect(buildI18nAlternates('/')).toEqual([
            { rel: 'alternate', hreflang: 'en', href: 'https://ai.dosa.dev/' },
            { rel: 'alternate', hreflang: 'zh-Hans', href: 'https://ai.dosa.dev/zh' },
            { rel: 'alternate', hreflang: 'x-default', href: 'https://ai.dosa.dev/' },
        ]);
        expect(buildI18nAlternates('/tools/grok-build')).toEqual([
            { rel: 'alternate', hreflang: 'en', href: 'https://ai.dosa.dev/tools/grok-build' },
            { rel: 'alternate', hreflang: 'zh-Hans', href: 'https://ai.dosa.dev/zh/tools/grok-build' },
            { rel: 'alternate', hreflang: 'x-default', href: 'https://ai.dosa.dev/tools/grok-build' },
        ]);
    });
});
