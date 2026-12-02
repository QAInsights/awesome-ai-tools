import { describe, expect, test } from 'bun:test';
import {
    buildStackBootstrapScript,
    buildStackShareLinks,
    countBootstrapCliTools,
    getToolInstallCommand,
} from './stack-bootstrap';
import { getCuratedStacks } from './curated-stacks';
import { isRecommendationCandidate } from './tool-availability.js';

describe('stack-bootstrap', () => {
    test('generates Bash and PowerShell bootstrap scripts with verified CLI commands and manual links', () => {
        const tools = [
            { slug: 'claude-code', name: 'Claude Code', url: 'https://claude.com/product/claude-code' },
            { slug: 'antigravity', name: 'Antigravity', url: 'https://antigravity.google' },
        ];
        const bash = buildStackBootstrapScript({
            title: 'Indie Hacker Stack',
            url: 'https://ai.dosa.dev/stacks/explore/indie-hacker-stack',
            tools,
            shell: 'bash',
        });
        expect(bash).toContain('#!/usr/bin/env bash');
        expect(bash).toContain('npm install -g @anthropic-ai/claude-code');
        expect(bash).toContain('# - Antigravity: https://antigravity.google/');
        expect(bash).toContain("printf '%s\\n' 'Stack bootstrap ready. View full stack: https://ai.dosa.dev/stacks/explore/indie-hacker-stack'");

        const pwsh = buildStackBootstrapScript({
            title: 'Indie Hacker Stack',
            url: 'https://ai.dosa.dev/stacks/explore/indie-hacker-stack',
            tools,
            shell: 'pwsh',
        });
        expect(pwsh).toContain('$ErrorActionPreference = "Stop"');
        expect(pwsh).toContain('npm install -g @anthropic-ai/claude-code');
        expect(pwsh).toContain("Write-Host 'Stack bootstrap ready. View full stack: https://ai.dosa.dev/stacks/explore/indie-hacker-stack'");
        expect(countBootstrapCliTools(tools)).toBe(1);
    });

    test('prevents shell injection across Bash and PowerShell for untrusted titles and URLs', () => {
        const bash = buildStackBootstrapScript({
            title: "My Stack\nrm -rf /\u001b[31m",
            url: "https://ai.dosa.dev/u/a/b?x=$(id)&y=`whoami`&z='quoted'\"dq\"",
            tools: [{ slug: 'custom', name: "Evil\nwhoami", url: 'javascript:alert(1)' }],
            shell: 'bash',
        });
        expect(bash).not.toContain('\nrm -rf /');
        expect(bash).not.toContain('\nwhoami');
        expect(bash).not.toContain('javascript:alert(1)');
        expect(bash).not.toContain('\u001b[31m');
        // Final print uses single-quoted Bash string with single quotes safely escaped
        expect(bash).toContain("printf '%s\\n' 'Stack bootstrap ready.");

        const pwsh = buildStackBootstrapScript({
            title: 'Stack `n $(whoami)',
            url: "https://ai.dosa.dev/u/a/b?x=$(whoami)&y='test'",
            tools: [],
            shell: 'pwsh',
        });
        // PowerShell single-quoted string does not expand $(...) or backticks and doubles single quotes
        expect(pwsh).toContain("Write-Host 'Stack bootstrap ready.");
        expect(pwsh).not.toContain('Write-Host "');

        // Non-http(s) stack URLs fall back cleanly
        const fallback = buildStackBootstrapScript({
            title: 'Fallback',
            url: 'javascript:alert(1)',
            tools: [],
            shell: 'bash',
        });
        expect(fallback).toContain('https://ai.dosa.dev/stacks/explore');
        expect(fallback).not.toContain('javascript:');
    });

    test('uses non-blocking openhands install and guards macOS-only warp cask on Linux', () => {
        const openhandsBash = getToolInstallCommand('openhands', 'bash');
        expect(openhandsBash).toBe('uv tool install --python 3.12 openhands-ai');
        expect(openhandsBash).not.toContain('serve');

        const warpBash = getToolInstallCommand('warp', 'bash');
        expect(warpBash).toContain('Darwin');
        expect(warpBash).toContain('brew install --cask warp');
    });

    test('builds X, LinkedIn, and safely escaped Markdown share links', () => {
        const share = buildStackShareLinks({
            title: 'Enterprise [Java] Stack',
            url: 'https://ai.dosa.dev/stacks/explore/enterprise-java-stack?a=(1)',
        });
        expect(share.x).toContain('https://x.com/intent/tweet?text=');
        expect(share.linkedin).toContain('https://www.linkedin.com/sharing/share-offsite/?url=');
        expect(share.markdown).toBe('[Enterprise Java Stack on ai.dosa.dev](https://ai.dosa.dev/stacks/explore/enterprise-java-stack?a=(1%29)');
    });
});

describe('curated-stacks', () => {
    test('every curated stack has unique slug, active catalog tools, and non-empty bootstrap scripts', () => {
        const stacks = getCuratedStacks();
        expect(stacks.length).toBeGreaterThanOrEqual(6);

        const seen = new Set<string>();
        for (const stack of stacks) {
            expect(seen.has(stack.slug)).toBe(false);
            seen.add(stack.slug);
            expect(stack.items.length).toBeGreaterThanOrEqual(3);
            expect(stack.bootstrapBash.length).toBeGreaterThan(40);
            expect(stack.bootstrapPwsh.length).toBeGreaterThan(40);
            for (const { tool } of stack.items) {
                expect(isRecommendationCandidate(tool)).toBe(true);
            }
        }
    });
});
