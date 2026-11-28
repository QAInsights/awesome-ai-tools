import { completeBadgeStep } from './onboarding.js';

const BADGE_URL = 'https://ai.dosa.dev/badge/featured.svg';
const SITE_URL = 'https://ai.dosa.dev';

export function buildSnippets(slug) {
    const link = slug ? `${SITE_URL}/tools/${slug}?ref=badge` : `${SITE_URL}/?ref=badge`;
    return {
        markdown: `[![Featured on ai.dosa.dev](${BADGE_URL})](${link})`,
        html: `<a href="${link}" target="_blank" rel="noopener"><img src="${BADGE_URL}" alt="Featured on ai.dosa.dev" width="212" height="44"></a>`,
    };
}

export function resolvePreselectedSlug(search, availableSlugs) {
    const slug = new URLSearchParams(search).get('tool') ?? '';
    return slug && availableSlugs.includes(slug) ? slug : '';
}

export function buildBadgeShareUrl(slug) {
    return slug ? `${SITE_URL}/badge?tool=${encodeURIComponent(slug)}` : `${SITE_URL}/badge`;
}

export function filterToolOptions(options, query) {
    const needle = String(query ?? '').trim().toLowerCase();
    if (!needle) return options;
    return options.filter(opt => !opt.value || opt.label.toLowerCase().includes(needle) || opt.value.toLowerCase().includes(needle));
}

export function resolveNextSelectedSlug(currentValue, filtered) {
    if (currentValue && filtered.some(opt => opt.value === currentValue)) {
        return currentValue;
    }
    const tools = filtered.filter(opt => opt.value);
    return tools.length === 1 ? tools[0].value : '';
}

export function shouldCompleteBadgeStep(targetId) {
    return targetId === 'badgeMd' || targetId === 'badgeHtml';
}

function initializeBadgePage() {
    const toolSelect = document.getElementById('badgeTool');
    const toolSearch = document.getElementById('badgeToolSearch');
    const toolCount = document.getElementById('badgeToolCount');
    const directLink = document.getElementById('badgeDirectLink');
    const markdown = document.getElementById('badgeMd');
    const html = document.getElementById('badgeHtml');
    const allOptions = toolSelect
        ? [...toolSelect.options].map(option => ({ value: option.value, label: option.textContent ?? '' }))
        : [];

    const updateSnippets = () => {
        const slug = toolSelect?.value ?? '';
        const snippets = buildSnippets(slug);
        if (markdown) markdown.textContent = snippets.markdown;
        if (html) html.textContent = snippets.html;
        if (directLink) directLink.textContent = buildBadgeShareUrl(slug);
    };

    if (toolSelect && typeof location !== 'undefined') {
        const available = allOptions.map(option => option.value);
        const preselected = resolvePreselectedSlug(location.search, available);
        if (preselected) toolSelect.value = preselected;
    }

    toolSearch?.addEventListener('input', () => {
        if (!toolSelect) return;
        const currentValue = toolSelect.value;
        const filtered = filterToolOptions(allOptions, toolSearch.value);
        toolSelect.innerHTML = '';
        for (const opt of filtered) {
            const el = document.createElement('option');
            el.value = opt.value;
            el.textContent = opt.label;
            toolSelect.appendChild(el);
        }
        const matchCount = filtered.filter(opt => opt.value).length;
        if (toolCount) toolCount.textContent = `${matchCount} tool${matchCount === 1 ? '' : 's'}`;
        toolSelect.value = resolveNextSelectedSlug(currentValue, filtered);
        updateSnippets();
    });

    toolSelect?.addEventListener('change', updateSnippets);
    updateSnippets();

    document.querySelectorAll('[data-copy-target]').forEach(button => {
        const originalLabel = button.textContent ?? 'Copy';
        button.addEventListener('click', async () => {
            const targetId = button.dataset.copyTarget;
            const target = document.getElementById(targetId);
            if (!target) return;
            await navigator.clipboard.writeText(target.textContent ?? '');
            // Copying a badge snippet is the "get your badge" onboarding step's
            // completion signal; a no-op for signed-out visitors (401).
            if (shouldCompleteBadgeStep(targetId)) {
                void completeBadgeStep();
            }
            button.textContent = 'Copied';
            setTimeout(() => {
                button.textContent = originalLabel;
            }, 1500);
        });
    });
}

if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', initializeBadgePage);
}
