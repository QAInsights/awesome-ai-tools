export const BANNER_AD_STATUSES = Object.freeze(['active', 'inactive', 'paused', 'draft'] as const);
export type BannerAdStatus = (typeof BANNER_AD_STATUSES)[number];

export interface BannerAd {
    id: string;
    name: string;
    text: string;
    cta: string;
    mobileCta: string;
    link: string;
    icon: string;
    status: BannerAdStatus;
    weight: number;
}

const ICON_KEY = /^[a-z0-9][a-z0-9-]*$/;
const LOCAL_ICON = /^\/images\/[a-z0-9][a-z0-9/_-]*\.(?:avif|png|svg|webp)$/i;

function nonEmptyString(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    return trimmed ? trimmed : null;
}

/** Referral placements may use HTTPS destinations or internal root-relative links. */
export function isSafeBannerLink(link: string): boolean {
    if (link.startsWith('/') && !link.startsWith('//')) return true;
    try {
        return new URL(link).protocol === 'https:';
    } catch {
        return false;
    }
}

export function isLocalBannerIcon(icon: string): boolean {
    return LOCAL_ICON.test(icon);
}

/** Named icons resolve against nav-icons.svg; local icons must live under /images/. */
export function isValidBannerIcon(icon: string): boolean {
    return ICON_KEY.test(icon) || isLocalBannerIcon(icon);
}

/** Normalize one untrusted JSON entry, returning null when required fields are unsafe or malformed. */
export function normalizeBannerAd(value: unknown): BannerAd | null {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const input = value as Record<string, unknown>;
    const id = nonEmptyString(input.id);
    const name = nonEmptyString(input.name);
    const text = nonEmptyString(input.text);
    const cta = nonEmptyString(input.cta);
    const mobileCta = nonEmptyString(input.mobileCta);
    const link = nonEmptyString(input.link);
    const icon = nonEmptyString(input.icon);
    const status = nonEmptyString(input.status);
    const weight = input.weight;

    if (!id || !name || !text || !cta || !mobileCta || !link || !icon || !status) return null;
    if (!BANNER_AD_STATUSES.includes(status as BannerAdStatus)) return null;
    if (!isSafeBannerLink(link) || !isValidBannerIcon(icon)) return null;
    if (typeof weight !== 'number' || !Number.isFinite(weight) || weight < 0) return null;

    return {
        id,
        name,
        text,
        cta,
        mobileCta,
        link,
        icon,
        status: status as BannerAdStatus,
        weight,
    };
}

/** Active, displayable ads in configuration order. Duplicate active IDs are ignored after the first. */
export function activeBannerAds(value: unknown): BannerAd[] {
    if (!Array.isArray(value)) return [];
    const seen = new Set<string>();
    const ads: BannerAd[] = [];
    for (const entry of value) {
        const ad = normalizeBannerAd(entry);
        if (!ad || ad.status !== 'active' || ad.weight <= 0 || seen.has(ad.id)) continue;
        seen.add(ad.id);
        ads.push(ad);
    }
    return ads;
}

/** Pick one weighted entry. Weights are relative; they do not need to sum to 100. */
export function selectWeightedBannerAd<T extends { weight: number }>(
    ads: readonly T[],
    random: () => number = Math.random,
): T | undefined {
    const eligible = ads.filter((ad) => Number.isFinite(ad.weight) && ad.weight > 0);
    const total = eligible.reduce((sum, ad) => sum + ad.weight, 0);
    if (!total) return undefined;

    const roll = random() * total;
    let cumulative = 0;
    for (const ad of eligible) {
        cumulative += ad.weight;
        if (roll < cumulative) return ad;
    }
    return eligible.at(-1);
}

export function withoutDismissedBannerAds<T extends { id: string }>(
    ads: readonly T[],
    dismissedIds: Iterable<string>,
): T[] {
    const dismissed = new Set(dismissedIds);
    return ads.filter((ad) => !dismissed.has(ad.id));
}
