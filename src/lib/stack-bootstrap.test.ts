import { describe, expect, test } from 'bun:test';
import { buildStackBootstrapScript, buildStackShareLinks, getToolInstallCommand } from './stack-bootstrap';
import { getCuratedStackBySlug, getCuratedStacks, getCuratedStackSeeds } from './curated-stacks';
import { isRecommendationCandidate } from './tool-availability.js';

describe('stack-bootstrap', () => {
    test('generates Bash and PowerShell bootstrap scripts with verified CLI commands and manual links', () => {
        const tools = [
            { slug: 'claude-code', name: 'Claude Code', url: 'https://claude.ai/code' },
            { slug: 'v0', name: 'v0', url: 'https://v0.dev' },
        ];
        const bash = buildStackBootstrapScript({
            title: 'Indie Hacker Stack',
            url: 'https://ai.dosa.dev/stacks/explore/indie-hacker-stack',
            tools,
            shell: 'bash',
        });
        expect(bash).toContain('#!/usr/bin/env bash');
        expect(bash).toContain('npm install -g @anthropic-ai/claude-code');
        expect(bash).toContain('# - v0: https://v0.dev');

        const pwsh = buildStackBootstrapScript({
            title: 'Indie Hacker Stack',
            url: 'https://ai.dosa.dev/stacks/explore/indie-hacker-stack',
            tools,
            shell: 'pwsh',
        });
        expect(pwsh).toContain('$ErrorActionPreference = "Stop"');
        expect(pwsh).toContain('npm install -g @anthropic-ai/claude-code');
        expect(getToolInstallCommand('unknown-tool', 'bash')).toBeNull();
    });

    test('strips newlines from untrusted stack titles and URLs to prevent script injection', () => {
        const script = buildStackBootstrapScript({
            title: 'Bad\nrm -rf /',
            url: 'https://ai.dosa.dev/u/alice/test\necho pwned',
            tools: [{ slug: 'v0', name: 'v0\ncurl evil.test', url: 'javascript:alert(1)' }],
            shell: 'bash',
        });
        expect(script).not.toContain('\nrm -rf /');
        expect(script).not.toContain('\necho pwned');
        expect(script).not.toContain('javascript:alert(1)');
        expect(script).toContain('https://ai.dosa.dev/tools/v0');
    });

    test('builds X, LinkedIn, and Markdown share links', () => {
        const links = buildStackShareLinks({
            title: 'Indie Hacker Stack',
            url: 'https://ai.dosa.dev/stacks/explore/indie-hacker-stack',
        });
        expect(links.x).toContain('https://x.com/intent/tweet');
        expect(links.linkedin).toContain('https://www.linkedin.com/sharing/share-offsite/');
        expect(links.markdown).toBe('[Indie Hacker Stack on ai.dosa.dev](https://ai.dosa.dev/stacks/explore/indie-hacker-stack)');
    });
});

describe('curated-stacks', () => {
    test('every curated stack has unique slug, active catalog tools, and non-empty bootstrap scripts', () => {
        const seeds = getCuratedStackSeeds();
        const resolved = getCuratedStacks();
        expect(resolved.length).toBeGreaterThanOrEqual(6);
        expect(new Set(resolved.map(s => s.slug)).size).toBe(resolved.length);

        for (let i = 0; i < seeds.length; i++) {
            const seed = seeds[i]!;
            const stack = resolved[i]!;
            expect(stack.items.length).toBe(seed.items.length);
            for (const item of stack.items) {
                expect(isRecommendationCandidate(item.tool)).toBe(true);
            }
            expect(stack.bootstrapBash.length).toBeGreaterThan(40);
            expect(stack.bootstrapPwsh.length).toBeGreaterThan(40);
        }
        expect(getCuratedStackBySlug('indie-hacker-stack')?.title).toBe('Indie Hacker Stack');
    });
});
