import { describe, expect, test } from 'bun:test';
import { entityKind, mascotSvg } from './mascot';

describe('calendar mascot art', () => {
    test('classifies labs and organizations', () => {
        for (const entity of ['OpenAI', 'DeepSeek', 'Mistral AI']) {
            expect(entityKind(entity)).toBe('lab');
        }
        for (const entity of [
            'Government of India',
            'United Nations',
            'NeurIPS',
            'Universite de Montreal',
            'IEEE/CVF',
            'The White House',
        ]) {
            expect(entityKind(entity)).toBe('org');
        }
    });

    test('selects the matching mascot pack and renders deterministically', () => {
        expect(mascotSvg('OpenAI', 48)).toContain('data-wf-pack="blocks"');
        expect(mascotSvg('Government of India', 48)).toContain('data-wf-pack="doodles"');
        expect(mascotSvg('OpenAI', 48, { history: true })).toContain('data-wf-pack="bloom"');
        expect(mascotSvg('OpenAI', 48)).toBe(mascotSvg('OpenAI', 48));
        expect(mascotSvg('OpenAI', 48, { history: true })).toBe(mascotSvg('OpenAI', 48, { history: true }));
    });

    test('enables reduced-motion-aware idle animation only when requested', () => {
        const still = mascotSvg('OpenAI', 48, { motion: 'off' });
        const animated = mascotSvg('OpenAI', 48, { motion: 'auto' });

        expect(still).not.toMatch(/@keyframes|animation\s*:/i);
        expect(animated).toContain('@media screen and (prefers-reduced-motion:no-preference)');
        expect(animated).toMatch(/@keyframes/);
    });

    test('suffixes SVG ids and their local references per rendered instance', () => {
        const first = mascotSvg('Government of India', 48, { history: true, motion: 'auto', idSuffix: 'first' });
        const second = mascotSvg('Government of India', 48, { history: true, motion: 'auto', idSuffix: 'second' });
        const ids = (svg: string) => [...svg.matchAll(/(?:^|\s)id="([^"]+)"/g)].map((match) => match[1]);

        expect(ids(first).length).toBeGreaterThan(1);
        expect(ids(first).every((id) => id?.endsWith('-first'))).toBe(true);
        expect(ids(second).every((id) => id?.endsWith('-second'))).toBe(true);
        expect(ids(first).some((id) => ids(second).includes(id))).toBe(false);
        expect(first).toContain(`url(#${ids(first)[1]})`);
    });
});
