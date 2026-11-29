/**
 * Shared Maker Kit helpers (plain JS so Astro pages, client JS, and Node scripts
 * share one single source of truth with zero duplication).
 */

export const SITE_URL = 'https://ai.dosa.dev';
export const REPO_URL = 'https://github.com/QAInsights/awesome-ai-tools';

export const BADGE_VARIANTS = Object.freeze({
    featured: Object.freeze({
        id: 'featured',
        label: 'Featured (Dark)',
        description: 'Signature obsidian & gold card for dark READMEs and hero sections.',
        path: '/badge/featured.svg',
        svgUrl: `${SITE_URL}/badge/featured.svg`,
        width: 212,
        height: 44,
        alt: 'Featured on ai.dosa.dev',
    }),
    light: Object.freeze({
        id: 'light',
        label: 'Featured (Light)',
        description: 'Warm light card for white backgrounds and light-themed docs.',
        path: '/badge/featured-light.svg',
        svgUrl: `${SITE_URL}/badge/featured-light.svg`,
        width: 212,
        height: 44,
        alt: 'Featured on ai.dosa.dev',
    }),
    compact: Object.freeze({
        id: 'compact',
        label: 'Compact Pill',
        description: '28px shields-style badge for dense GitHub README badge rows.',
        path: '/badge/compact.svg',
        svgUrl: `${SITE_URL}/badge/compact.svg`,
        width: 168,
        height: 28,
        alt: 'Featured on ai.dosa.dev',
    }),
});

export function getBadgeVariant(variantId = 'featured') {
    return BADGE_VARIANTS[variantId] ?? BADGE_VARIANTS.featured;
}

export function buildToolLink(slug, ref = 'badge') {
    const clean = String(slug ?? '').trim();
    const base = clean ? `${SITE_URL}/tools/${encodeURIComponent(clean)}` : `${SITE_URL}/`;
    return ref ? `${base}?ref=${encodeURIComponent(ref)}` : base;
}

export function buildBadgeSnippets(slug, variantId = 'featured') {
    const variant = getBadgeVariant(variantId);
    const link = buildToolLink(slug, 'badge');
    return {
        variant: variant.id,
        link,
        svgUrl: variant.svgUrl,
        width: variant.width,
        height: variant.height,
        markdown: `[![${variant.alt}](${variant.svgUrl})](${link})`,
        html: `<a href="${link}" target="_blank" rel="noopener"><img src="${variant.svgUrl}" alt="${variant.alt}" width="${variant.width}" height="${variant.height}"></a>`,
        rst: `.. image:: ${variant.svgUrl}\n   :target: ${link}\n   :alt: ${variant.alt}`,
    };
}

export function buildBadgeShareUrl(slug) {
    const clean = String(slug ?? '').trim();
    return clean ? `${SITE_URL}/badge?tool=${encodeURIComponent(clean)}` : `${SITE_URL}/badge`;
}

export function buildClaimUpdateUrl({ name, slug }) {
    const title = `Update listing: ${name || slug || 'Tool'}`;
    const body = [
        `Tool page: ${buildToolLink(slug, '')}`,
        '',
        'Requested updates (pricing, description, features, or homepage URL):',
        '- ',
    ].join('\n');
    const params = new URLSearchParams({ title, body, labels: 'listing-update' });
    return `${REPO_URL}/issues/new?${params.toString()}`;
}

export function buildMakerShareKit({ name, slug }) {
    const cleanSlug = String(slug ?? '').trim();
    const displayName = String(name ?? '').trim() || cleanSlug || 'our AI coding tool';
    const toolUrl = buildToolLink(cleanSlug, '');
    const shareUrl = buildToolLink(cleanSlug, 'social');
    const badgePageUrl = buildBadgeShareUrl(cleanSlug);
    const ogImageUrl = cleanSlug ? `${SITE_URL}/images/og/${encodeURIComponent(cleanSlug)}.png` : `${SITE_URL}/images/og-image.png`;
    const postText = cleanSlug
        ? `${displayName} is now featured on ai.dosa.dev — a curated directory of AI coding tools, comparisons, and alternatives.\n\nCheck out our listing: ${shareUrl}`
        : `Explore 530+ curated AI coding tools, comparisons, and alternatives on ai.dosa.dev: ${shareUrl}`;
    return {
        toolUrl,
        shareUrl,
        badgePageUrl,
        ogImageUrl,
        updateIssueUrl: buildClaimUpdateUrl({ name: displayName, slug: cleanSlug }),
        postText,
        xUrl: `https://twitter.com/intent/tweet?text=${encodeURIComponent(postText)}`,
        linkedInUrl: `https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(postText)}`,
    };
}

export function buildMakerOutreachMessage({ name, slug }) {
    const featured = buildBadgeSnippets(slug, 'featured');
    const compact = buildBadgeSnippets(slug, 'compact');
    const kit = buildMakerShareKit({ name, slug });
    return [
        `Hi ${name} team!`,
        '',
        `We just featured **${name}** on [ai.dosa.dev](${kit.toolUrl}) — our curated directory of AI coding tools, comparisons, and alternatives.`,
        '',
        `If you'd like to showcase it in your GitHub README or docs, here are ready-to-paste badges linking directly to your listing:`,
        '',
        '**Compact README pill (28px):**',
        '```markdown',
        compact.markdown,
        '```',
        '',
        '**Featured card (44px):**',
        '```markdown',
        featured.markdown,
        '```',
        '',
        `- Preview dark/light/compact badges, HTML/RST snippets & launch post copy: ${kit.badgePageUrl}`,
        `- Custom social preview card (OG image): ${kit.ogImageUrl}`,
        `- Want to update your pricing, description, or links? Open a quick update request: ${kit.updateIssueUrl}`,
    ].join('\n');
}
