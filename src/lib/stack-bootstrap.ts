/**
 * Bootstrap CLI script generator & social share helpers for developer AI stacks.
 *
 * Generates safe, copy-pasteable Bash (macOS/Linux) and PowerShell (Windows)
 * setup scripts from any stack's tool list — using verified CLI/package-manager
 * commands where available and clean setup links for web/GUI tools.
 */

export type BootstrapShell = 'bash' | 'pwsh';

export interface BootstrapToolLike {
    slug: string;
    name: string;
    url?: string;
}

interface InstallRecipe {
    bash: string;
    pwsh?: string;
    note?: string;
}

const INSTALL_RECIPES: Readonly<Record<string, InstallRecipe>> = Object.freeze({
    'claude-code': { bash: 'npm install -g @anthropic-ai/claude-code', pwsh: 'npm install -g @anthropic-ai/claude-code' },
    'codex-cli': { bash: 'npm install -g @openai/codex', pwsh: 'npm install -g @openai/codex' },
    'gemini-cli': { bash: 'npm install -g @google/gemini-cli', pwsh: 'npm install -g @google/gemini-cli' },
    'opencode': { bash: 'curl -fsSL https://opencode.ai/install | bash', pwsh: 'npm install -g opencode-ai' },
    'aider': { bash: 'python3 -m pip install -U aider-chat', pwsh: 'py -m pip install -U aider-chat' },
    'promptfoo': { bash: 'npm install -g promptfoo', pwsh: 'npm install -g promptfoo' },
    'cline': { bash: 'code --install-extension saoudrizwan.claude-dev', pwsh: 'code --install-extension saoudrizwan.claude-dev' },
    'kilo-code': { bash: 'code --install-extension kilocode.kilo-code', pwsh: 'code --install-extension kilocode.kilo-code' },
    'github-copilot': { bash: 'code --install-extension GitHub.copilot', pwsh: 'code --install-extension GitHub.copilot' },
    'snyk-code': { bash: 'npm install -g snyk', pwsh: 'npm install -g snyk' },
    'zed': { bash: 'curl -f https://zed.dev/install.sh | sh', pwsh: 'winget install -e --id ZedIndustries.Zed' },
    'warp': { bash: 'brew install --cask warp', pwsh: 'winget install -e --id Warp.Warp' },
    'openhands': { bash: 'uvx --python 3.12 --from openhands-ai openhands serve', pwsh: 'uvx --python 3.12 --from openhands-ai openhands serve' },
    'workmux': { bash: 'cargo install workmux', pwsh: 'cargo install workmux' },
});

function sanitizeComment(value: string): string {
    return String(value ?? '').replace(/[\r\n]+/g, ' ').trim();
}

function safeUrl(url: string | undefined, slug: string): string {
    const raw = sanitizeComment(url ?? '');
    if (/^https?:\/\//i.test(raw)) return raw;
    return `https://ai.dosa.dev/tools/${encodeURIComponent(slug)}`;
}

export function getToolInstallCommand(slug: string, shell: BootstrapShell = 'bash'): string | null {
    const recipe = INSTALL_RECIPES[slug];
    if (!recipe) return null;
    return shell === 'pwsh' ? (recipe.pwsh ?? recipe.bash) : recipe.bash;
}

export function buildStackBootstrapScript(input: {
    title: string;
    url: string;
    tools: readonly BootstrapToolLike[];
    shell?: BootstrapShell;
}): string {
    const shell = input.shell ?? 'bash';
    const title = sanitizeComment(input.title || 'AI Developer Stack');
    const stackUrl = sanitizeComment(input.url || 'https://ai.dosa.dev/stacks/explore');
    const lines: string[] = shell === 'pwsh'
        ? [
            `# ${title} — Windows PowerShell Bootstrap`,
            `# Source: ${stackUrl}`,
            '$ErrorActionPreference = "Stop"',
            '',
        ]
        : [
            '#!/usr/bin/env bash',
            `# ${title} — macOS / Linux Bootstrap`,
            `# Source: ${stackUrl}`,
            'set -euo pipefail',
            '',
        ];

    const manualTools: BootstrapToolLike[] = [];
    for (const tool of input.tools) {
        const cmd = getToolInstallCommand(tool.slug, shell);
        const name = sanitizeComment(tool.name || tool.slug);
        if (cmd) {
            lines.push(`# ${name}`);
            lines.push(cmd);
            lines.push('');
        } else {
            manualTools.push(tool);
        }
    }

    if (manualTools.length > 0) {
        lines.push('# Web / GUI tools (open or install from vendor site):');
        for (const tool of manualTools) {
            lines.push(`# - ${sanitizeComment(tool.name || tool.slug)}: ${safeUrl(tool.url, tool.slug)}`);
        }
        lines.push('');
    }

    lines.push(shell === 'pwsh'
        ? `Write-Host "Stack bootstrap ready. View full stack: ${stackUrl}"`
        : `echo "Stack bootstrap ready. View full stack: ${stackUrl}"`);

    return lines.join('\n');
}

export function buildStackShareLinks(input: { title: string; url: string }) {
    const title = sanitizeComment(input.title || 'AI Developer Stack');
    const url = sanitizeComment(input.url);
    const tweet = `${title} — curated AI coding stack on @dosa_dev`;
    return {
        x: `https://x.com/intent/tweet?text=${encodeURIComponent(tweet)}&url=${encodeURIComponent(url)}`,
        linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`,
        markdown: `[${title} on ai.dosa.dev](${url})`,
    };
}
