import { describe, expect, test } from 'bun:test';
import { getCategoriesDetailed, getToolBySlug } from './tools';
import { categoryPageMarkdown, toolPageMarkdown } from './tool-markdown';

describe('tool-markdown', () => {
    test('renders tool detail markdown with pricing, features, and links', () => {
        const grokBuild = getToolBySlug('grok-build');
        expect(grokBuild).toBeDefined();
        const md = toolPageMarkdown(grokBuild!);
        expect(md).toContain(`# Grok Build ${String.fromCodePoint(0x2014)} AI Coding Tool Review & Pricing`);
        expect(md).toContain('Source: https://ai.dosa.dev/tools/grok-build');
        expect(md).toContain('## At a glance');
        expect(md).toContain('## Top alternatives');
    });

    test('renders successor line for discontinued tools', () => {
        const cont = getToolBySlug('continue');
        expect(cont).toBeDefined();
        const md = toolPageMarkdown(cont!);
        expect(md).toContain('- **Status**: discontinued');
        expect(md).toContain('- **Successor**: [Grok Build](https://ai.dosa.dev/tools/grok-build)');
    });

    test('renders category markdown table and ranked tool list', () => {
        const categories = getCategoriesDetailed();
        expect(categories.length).toBeGreaterThan(0);
        const cat = categories[0]!;
        const md = categoryPageMarkdown(cat);
        expect(md).toContain(`# ${cat.name} — AI Coding Tools Directory`);
        expect(md).toContain(`Source: https://ai.dosa.dev/category/${cat.slug}`);
        expect(md).toContain('## Comparison table');
        expect(md).toContain('## Tools in this category');
    });
});
