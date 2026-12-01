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
        expect(localizedHref('en', '/tools/cursor/')).toBe('/tools/cursor');
        expect(localizedHref('zh', '/tools/cursor/')).toBe('/zh/tools/cursor');
        expect(localizedCanonical('zh', '/category/ai-ides')).toBe('https://ai.dosa.dev/zh/category/ai-ides');
    });

    test('builds reciprocal en, zh-Hans, and x-default hreflang alternates', () => {
        expect(buildI18nAlternates('/')).toEqual([
            { rel: 'alternate', hreflang: 'en', href: 'https://ai.dosa.dev/' },
            { rel: 'alternate', hreflang: 'zh-Hans', href: 'https://ai.dosa.dev/zh' },
            { rel: 'alternate', hreflang: 'x-default', href: 'https://ai.dosa.dev/' },
        ]);
        expect(buildI18nAlternates('/tools/cursor')).toEqual([
            { rel: 'alternate', hreflang: 'en', href: 'https://ai.dosa.dev/tools/cursor' },
            { rel: 'alternate', hreflang: 'zh-Hans', href: 'https://ai.dosa.dev/zh/tools/cursor' },
            { rel: 'alternate', hreflang: 'x-default', href: 'https://ai.dosa.dev/tools/cursor' },
        ]);
    });
});
