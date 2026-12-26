const RESERVED_GITHUB_PATHS = new Set(['features', 'apps', 'marketplace', 'topics', 'orgs']);

/** Tools whose site favicon is too small or generic; the GitHub owner's avatar is sharper. */
const ICON_OWNERS: Readonly<Record<string, string>> = {
    trae: 'Trae-AI',
    zed: 'zed-industries',
};

/** Bump when the upstream source changes so browsers drop the previously cached icons. */
const ICON_VERSION = 2;

export function toolIconSrc(slug: string): string {
    return `/api/tool-icon/${encodeURIComponent(slug)}?v=${ICON_VERSION}`;
}

const githubAvatar = (owner: string) => `https://github.com/${encodeURIComponent(owner)}.png?size=160`;

export function toolIconUpstreamUrl(toolUrl: string | undefined | null, slug = ''): string | null {
    if (!toolUrl) return null;

    try {
        const parsedUrl = new URL(toolUrl);
        if (!['http:', 'https:'].includes(parsedUrl.protocol) || !parsedUrl.hostname) return null;
        if (Object.hasOwn(ICON_OWNERS, slug)) return githubAvatar(ICON_OWNERS[slug]!);
        if (/^(?:www\.)?github\.com$/.test(parsedUrl.hostname)) {
            const owner = parsedUrl.pathname.split('/')[1] ?? '';
            return githubAvatar(/^[a-z\d-]+$/i.test(owner) && !RESERVED_GITHUB_PATHS.has(owner.toLowerCase()) ? owner : 'github');
        }
        return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(parsedUrl.hostname)}&sz=128`;
    } catch {
        return null;
    }
}
