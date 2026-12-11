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
        expect(mascotSvg('OpenAI', 48)).toContain('data-wf-motion="off"');
        expect(mascotSvg('OpenAI', 48, { motion: 'hover' })).toContain('data-wf-motion="hover"');
        expect(mascotSvg('Government of India', 48)).toContain('data-wf-pack="doodles"');
        expect(mascotSvg('OpenAI', 48, { history: true })).toContain('data-wf-pack="bloom"');
        expect(mascotSvg('OpenAI', 48)).toBe(mascotSvg('OpenAI', 48));
        expect(mascotSvg('OpenAI', 48, { history: true })).toBe(mascotSvg('OpenAI', 48, { history: true }));
    });

    test('suffixes SVG ids and their local references per rendered instance', () => {
        const first = mascotSvg('Government of India', 48, { history: true, idSuffix: 'first' });
        const second = mascotSvg('Government of India', 48, { history: true, idSuffix: 'second' });
        const ids = (svg: string) => [...svg.matchAll(/(?:^|\s)id="([^"]+)"/g)].map((match) => match[1]);

        expect(ids(first).length).toBeGreaterThan(1);
        expect(ids(first).every((id) => id?.endsWith('-first'))).toBe(true);
        expect(ids(second).every((id) => id?.endsWith('-second'))).toBe(true);
        expect(ids(first).some((id) => ids(second).includes(id))).toBe(false);
        expect(first).toContain(`url(#${ids(first)[1]})`);
    });
});
