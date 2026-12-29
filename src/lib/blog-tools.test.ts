import { describe, expect, test } from 'bun:test';
import { getPostTools } from './blog-tools';

const catalog = ['aider', 'claude-code', 'cline', 'goose', 'grok-build', 'kilo-code', 'opencode', 'roo-code'].map(slug => ({ slug }));
const slugs = (body: string, override?: string[]) => getPostTools(body, catalog, override).map(tool => tool.slug);

describe('blog post tools', () => {
    test('uses tool links in first-appearance order without duplicates or unknown slugs', () => {
        const body = [
            '[Cline](/tools/cline) and [calculator](/tools/cost-calculator).',
            '<a href="/tools/aider">Aider</a> [Goose](https://ai.dosa.dev/tools/goose/alternatives)',
            '[again](/tools/cline#pricing) [other site](https://example.com/tools/opencode)',
        ].join('\n');
        expect(slugs(body)).toEqual(['cline', 'aider', 'goose']);
    });

    test('ignores links inside code and bare name mentions', () => {
        expect(slugs('Cline rocks. `[a](/tools/cline)`\n```md\n[b](/tools/aider)\n```')).toEqual([]);
    });

    test('follows renamed slugs and dedupes against the new slug', () => {
        expect(slugs('[Cursor](/tools/cursor) [Grok](/tools/grok-build)')).toEqual(['grok-build']);
        expect(slugs('', ['cursor'])).toEqual(['grok-build']);
    });

    test('prefers the frontmatter list, including an empty one', () => {
        const body = '[Cline](/tools/cline)';
        expect(slugs(body, ['goose', 'nope', 'aider', 'goose'])).toEqual(['goose', 'aider']);
        expect(slugs(body, [])).toEqual([]);
    });

    test('caps the list at six', () => {
        const body = catalog.map(tool => `[x](/tools/${tool.slug})`).join(' ');
        expect(slugs(body)).toEqual(catalog.slice(0, 6).map(tool => tool.slug));
        expect(slugs('', catalog.map(tool => tool.slug))).toHaveLength(6);
    });
});
