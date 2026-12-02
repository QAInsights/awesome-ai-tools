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
}

const FALLBACK_STACK_URL = 'https://ai.dosa.dev/stacks/explore';

const INSTALL_RECIPES: Readonly<Record<string, InstallRecipe>> = Object.freeze({
    'claude-code': { bash: 'npm install -g @anthropic-ai/claude-code', pwsh: 'npm install -g @anthropic-ai/claude-code' },
    'codex-cli': { bash: 'npm install -g @openai/codex', pwsh: 'npm install -g @openai/codex' },
    'gemini-cli': { bash: 'npm install -g @google/gemini-cli', pwsh: 'npm install -g @google/gemini-cli' },
    'opencode': { bash: 'curl -fsSL https://opencode.ai/install | bash', pwsh: 'npm install -g opencode-ai' },
    'aider': { bash: 'uv tool install aider-chat', pwsh: 'uv tool install aider-chat' },
    'promptfoo': { bash: 'npm install -g promptfoo', pwsh: 'npm install -g promptfoo' },
    'cline': { bash: 'code --install-extension saoudrizwan.claude-dev', pwsh: 'code --install-extension saoudrizwan.claude-dev' },
    'kilo-code': { bash: 'code --install-extension kilocode.kilo-code', pwsh: 'code --install-extension kilocode.kilo-code' },
    'github-copilot': { bash: 'code --install-extension GitHub.copilot', pwsh: 'code --install-extension GitHub.copilot' },
    'snyk-code': { bash: 'npm install -g snyk', pwsh: 'npm install -g snyk' },
    'zed': { bash: 'curl -f https://zed.dev/install.sh | sh', pwsh: 'winget install -e --id ZedIndustries.Zed' },
    'warp': {
        bash: "if [[ \"$(uname -s)\" == \"Darwin\" ]]; then brew install --cask warp; else printf '%s\\n' 'Install Warp on Linux: https://www.warp.dev/download'; fi",
        pwsh: 'winget install -e --id Warp.Warp',
    },
    'openhands': { bash: 'uv tool install --python 3.12 openhands-ai', pwsh: 'uv tool install --python 3.12 openhands-ai' },
    'workmux': { bash: 'cargo install workmux', pwsh: 'cargo install workmux' },
});

function sanitizeComment(value: string): string {
    return String(value ?? '')
        .replace(/\u001b\[[0-9;]*[A-Za-z]/g, '')
        .replace(/[\u0000-\u001f\u007f\u0085\u2028\u2029]+/g, ' ')
        .trim();
}

function safeHttpUrl(rawUrl: string | undefined, fallback: string): string {
    const cleaned = sanitizeComment(rawUrl ?? '');
    try {
        const parsed = new URL(cleaned);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
            return parsed.href;
        }
    } catch { /* fall through */ }
    return fallback;
}

function safeToolUrl(url: string | undefined, slug: string): string {
    return safeHttpUrl(url, `https://ai.dosa.dev/tools/${encodeURIComponent(slug)}`);
}

function bashSingleQuote(value: string): string {
    return `'${value.replace(/'/g, "'\\''")}'`;
}

function pwshSingleQuote(value: string): string {
    return `'${value.replace(/'/g, "''")}'`;
}

export function getToolInstallCommand(slug: string, shell: BootstrapShell = 'bash'): string | null {
    const recipe = INSTALL_RECIPES[slug];
    if (!recipe) return null;
    return shell === 'pwsh' ? (recipe.pwsh ?? recipe.bash) : recipe.bash;
}

export function countBootstrapCliTools(tools: readonly BootstrapToolLike[]): number {
    return tools.filter(tool => getToolInstallCommand(tool.slug, 'bash') !== null).length;
}

export function buildStackBootstrapScript(input: {
    title: string;
    url: string;
    tools: readonly BootstrapToolLike[];
    shell?: BootstrapShell;
}): string {
    const shell = input.shell ?? 'bash';
    const title = sanitizeComment(input.title || 'AI Developer Stack');
    const stackUrl = safeHttpUrl(input.url, FALLBACK_STACK_URL);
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
            lines.push(`# - ${sanitizeComment(tool.name || tool.slug)}: ${safeToolUrl(tool.url, tool.slug)}`);
        }
        lines.push('');
    }

    const doneMsg = `Stack bootstrap ready. View full stack: ${stackUrl}`;
    lines.push(shell === 'pwsh'
        ? `Write-Host ${pwshSingleQuote(doneMsg)}`
        : `printf '%s\\n' ${bashSingleQuote(doneMsg)}`);

    return lines.join('\n');
}

export function buildStackShareLinks(input: { title: string; url: string }) {
    const title = sanitizeComment(input.title || 'AI Developer Stack');
    const url = safeHttpUrl(input.url, FALLBACK_STACK_URL);
    const safeMarkdownTitle = title.replace(/[\[\]]/g, '').trim() || 'AI Developer Stack';
    const safeMarkdownUrl = url.replace(/\)/g, '%29');
    const tweet = `${title} — curated AI coding stack on @dosa_dev`;
    return {
        x: `https://x.com/intent/tweet?text=${encodeURIComponent(tweet)}&url=${encodeURIComponent(url)}`,
        linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`,
        markdown: `[${safeMarkdownTitle} on ai.dosa.dev](${safeMarkdownUrl})`,
    };
}
