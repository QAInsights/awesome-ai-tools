import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'bun:test';
import configuredBannerAds from '../data/banner-ads.json';
import {
    activeBannerAds,
    isLocalBannerIcon,
    isSafeBannerLink,
    isValidBannerIcon,
    normalizeBannerAd,
    selectWeightedBannerAd,
    withoutDismissedBannerAds,
} from './banner-ads';

const validAd = {
    id: 'past-dev',
    name: 'past.dev',
    text: 'Get 50,000 credits for the memory layer for AI agents',
    cta: 'Try past.dev',
    mobileCta: 'Open',
    link: 'https://app.past.dev/?ref=hgmx6wseh5',
    icon: 'new',
    status: 'active' as const,
    weight: 100,
};

function ad(overrides: Record<string, unknown> = {}) {
    return { ...validAd, ...overrides };
}

describe('normalizeBannerAd', () => {
    test('accepts a valid active ad and trims text fields', () => {
        expect(normalizeBannerAd(ad({ id: ' past-dev ', weight: 67.5 }))).toEqual({ ...validAd, weight: 67.5 });
    });

    test('accepts zero weight as valid configuration but not as displayable inventory', () => {
        expect(normalizeBannerAd(ad({ weight: 0 }))?.weight).toBe(0);
        expect(activeBannerAds([ad({ weight: 0 })])).toEqual([]);
    });

    test('rejects missing required fields, negative weights, and non-numeric weights', () => {
        expect(normalizeBannerAd({})).toBeNull();
        expect(normalizeBannerAd(ad({ text: '' }))).toBeNull();
        expect(normalizeBannerAd(ad({ weight: -1 }))).toBeNull();
        expect(normalizeBannerAd(ad({ weight: '100' }))).toBeNull();
        expect(normalizeBannerAd(ad({ weight: Number.NaN }))).toBeNull();
    });

    test('rejects unknown statuses and invalid icons', () => {
        expect(normalizeBannerAd(ad({ status: 'live' }))).toBeNull();
        expect(normalizeBannerAd(ad({ icon: 'bad icon' }))).toBeNull();
        expect(normalizeBannerAd(ad({ icon: 'https://evil.example/icon.png' }))).toBeNull();
    });
});

describe('banner link and icon safety', () => {
    test('allows HTTPS and internal root-relative links only', () => {
        expect(isSafeBannerLink('https://example.com/?ref=abc')).toBe(true);
        expect(isSafeBannerLink('/advertise')).toBe(true);
        expect(isSafeBannerLink('http://example.com')).toBe(false);
        expect(isSafeBannerLink('//example.com')).toBe(false);
        expect(isSafeBannerLink('javascript:alert(1)')).toBe(false);
    });

    test('allows sprite keys and local image icons only', () => {
        expect(isValidBannerIcon('megaphone')).toBe(true);
        expect(isValidBannerIcon('/images/products/quick-links.png')).toBe(true);
        expect(isLocalBannerIcon('/images/products/quick-links.webp')).toBe(true);
        expect(isValidBannerIcon('../secret.png')).toBe(false);
        expect(isValidBannerIcon('/evil/icon.png')).toBe(false);
    });
});

describe('activeBannerAds', () => {
    test('keeps only active positive-weight ads in configuration order', () => {
        expect(activeBannerAds([
            ad({ id: 'paused', status: 'paused', weight: 90 }),
            ad({ id: 'first', weight: 20 }),
            ad({ id: 'zero', weight: 0 }),
            ad({ id: 'second', weight: 80 }),
        ]).map((entry) => entry.id)).toEqual(['first', 'second']);
    });

    test('ignores duplicate active IDs after the first entry', () => {
        expect(activeBannerAds([
            ad({ id: 'same', weight: 50 }),
            ad({ id: 'same', weight: 100 }),
            ad({ id: 'other', weight: 25 }),
        ]).map((entry) => [entry.id, entry.weight])).toEqual([['same', 50], ['other', 25]]);
    });

    test('the checked-in configuration is valid and has active inventory', () => {
        expect(configuredBannerAds.map((entry) => normalizeBannerAd(entry)).every(Boolean)).toBe(true);
        expect(activeBannerAds(configuredBannerAds).length).toBeGreaterThan(0);
    });

    test('checked-in icons resolve to a sprite symbol or a file in public/', () => {
        const sprite = readFileSync(join(process.cwd(), 'public/images/nav-icons.svg'), 'utf8');
        for (const entry of activeBannerAds(configuredBannerAds)) {
            if (isLocalBannerIcon(entry.icon)) {
                expect(existsSync(join(process.cwd(), 'public', entry.icon))).toBe(true);
            } else {
                expect(sprite).toContain(`id="${entry.icon}"`);
            }
        }
    });
});

const weighted = [
    { id: 'a', weight: 70 },
    { id: 'b', weight: 30 },
];

describe('selectWeightedBannerAd', () => {

    test('selects entries proportionally at exact weight boundaries', () => {
        expect(selectWeightedBannerAd(weighted, () => 0)?.id).toBe('a');
        expect(selectWeightedBannerAd(weighted, () => 0.699999)?.id).toBe('a');
        expect(selectWeightedBannerAd(weighted, () => 0.7)?.id).toBe('b');
        expect(selectWeightedBannerAd(weighted, () => 0.999999)?.id).toBe('b');
    });

    test('normalizes weights that do not total 100', () => {
        const ads = [
            { id: 'a', weight: 2 },
            { id: 'b', weight: 6 },
        ];
        expect(selectWeightedBannerAd(ads, () => 0.24)?.id).toBe('a');
        expect(selectWeightedBannerAd(ads, () => 0.25)?.id).toBe('b');
    });

    test('skips non-positive weights and returns undefined when nothing is displayable', () => {
        expect(selectWeightedBannerAd([
            { id: 'zero', weight: 0 },
            { id: 'negative', weight: -1 },
            { id: 'yes', weight: 1 },
        ], () => 0)?.id).toBe('yes');
        expect(selectWeightedBannerAd([{ id: 'zero', weight: 0 }], () => 0)).toBeUndefined();
        expect(selectWeightedBannerAd([], () => 0)).toBeUndefined();
    });
});

test('withoutDismissedBannerAds removes only selected IDs', () => {
    expect(withoutDismissedBannerAds(weighted, ['b']).map((entry) => entry.id)).toEqual(['a']);
    expect(withoutDismissedBannerAds(weighted, [])).toEqual(weighted);
});
