const SITE_ORIGIN = 'https://ai.dosa.dev';

export interface HreflangAlternate {
    rel: 'alternate';
    hreflang: 'en' | 'zh-Hans' | 'x-default';
    href: string;
}

function normalizeI18nPath(i18nPath: string): string {
    const trimmed = i18nPath.replace(/\/+$/, '');
    return trimmed === '' ? '/' : trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

/** Internal link path matching Cloudflare's `drop-trailing-slash` (`/` and `/zh`, never `/zh/`). */
export function localizedHref(lang: string, i18nPath: string): string {
    const normalized = normalizeI18nPath(i18nPath);
    if (lang === 'zh') {
        return normalized === '/' ? '/zh' : `/zh${normalized}`;
    }
    return normalized;
}

/** Absolute canonical URL for a localized page. */
export function localizedCanonical(lang: string, i18nPath: string): string {
    return `${SITE_ORIGIN}${localizedHref(lang, i18nPath)}`;
}

/** Reciprocal hreflang alternates (`en`, `zh-Hans`, `x-default` -> `en`). */
export function buildI18nAlternates(i18nPath: string): HreflangAlternate[] {
    const enUrl = localizedCanonical('en', i18nPath);
    const zhUrl = localizedCanonical('zh', i18nPath);
    return [
        { rel: 'alternate', hreflang: 'en', href: enUrl },
        { rel: 'alternate', hreflang: 'zh-Hans', href: zhUrl },
        { rel: 'alternate', hreflang: 'x-default', href: enUrl },
    ];
}
