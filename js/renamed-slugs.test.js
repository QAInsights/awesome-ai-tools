import { describe, expect, test } from 'bun:test';
import { RENAMED_SLUGS, resolveRenamedSlug } from './renamed-slugs.js';

describe('renamed tool slugs', () => {
    test('resolves legacy slugs and leaves canonical or unrelated slugs unchanged', () => {
        expect(RENAMED_SLUGS).toEqual({ cursor: 'grok-build' });
        expect(resolveRenamedSlug('cursor')).toBe('grok-build');
        expect(resolveRenamedSlug('grok-build')).toBe('grok-build');
        expect(resolveRenamedSlug('claude-code')).toBe('claude-code');
    });
});
