import { describe, expect, test } from 'bun:test';
import { buildBreadcrumbList } from './seo-jsonld';

describe('buildBreadcrumbList', () => {
    test('builds 1-indexed schema.org BreadcrumbList', () => {
        expect(buildBreadcrumbList([
            { name: 'Home', item: 'https://ai.dosa.dev/' },
            { name: 'Workflow guides', item: 'https://ai.dosa.dev/guides' },
        ])).toEqual({
            '@type': 'BreadcrumbList',
            itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://ai.dosa.dev/' },
                { '@type': 'ListItem', position: 2, name: 'Workflow guides', item: 'https://ai.dosa.dev/guides' },
            ],
        });
    });
});
