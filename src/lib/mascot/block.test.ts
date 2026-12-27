import { describe, expect, test } from 'bun:test';
import { blockMascotSvg } from './block';

const ids = (svg: string) => [...svg.matchAll(/\bid="([^"]+)"/g)].map(([, id]) => id!);

describe('blockMascotSvg', () => {
    test('namespaces every SVG id per instance', () => {
        const hero = blockMascotSvg('hero');
        const field = blockMascotSvg('field');
        const heroIds = ids(hero);
        const fieldIds = ids(field);

        expect(new Set(heroIds).size).toBe(heroIds.length);
        expect(new Set(fieldIds).size).toBe(fieldIds.length);
        expect(heroIds.some(id => fieldIds.includes(id))).toBe(false);
    });

    test('marks the SVG decorative and removes its title and dimensions', () => {
        const svg = blockMascotSvg('hero');
        const root = svg.match(/<svg\b[^>]*>/)?.[0] ?? '';

        expect(svg).not.toContain('<title');
        expect(svg).toContain('aria-hidden="true" focusable="false"');
        expect(root).toContain('class="mascot-svg"');
        expect(root).not.toMatch(/\s(?:width|height)=/);
    });

    test('rewrites CSS selectors and keyframe names', () => {
        const svg = blockMascotSvg('hero');

        expect(svg).toContain('#robo-block-hero ');
        expect(svg).toContain('robo-block-hero-bob');
        expect(svg).not.toContain('robo-block-bob');
    });

    test('preserves the reduced-motion media query', () => {
        expect(blockMascotSvg('hero')).toContain('prefers-reduced-motion:no-preference');
    });
});
