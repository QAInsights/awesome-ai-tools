import { completeBadgeStep } from './onboarding.js';
import { resolveRenamedSlug } from './renamed-slugs.js';
import {
    buildBadgeShareUrl,
    buildBadgeSnippets,
    buildMakerShareKit,
    getBadgeVariant,
} from '../src/lib/maker-kit.js';

export { buildBadgeShareUrl };

export function buildSnippets(slug, variantId = 'featured') {
    const { markdown, html, rst } = buildBadgeSnippets(slug, variantId);
    return { markdown, html, rst };
}

export function resolvePreselectedSlug(search, availableSlugs) {
    const requestedSlug = new URLSearchParams(search).get('tool') ?? '';
    const resolvedSlug = resolveRenamedSlug(requestedSlug);
    const slug = availableSlugs.includes(resolvedSlug) ? resolvedSlug : requestedSlug;
    return slug && availableSlugs.includes(slug) ? slug : '';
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
    return targetId === 'badgeMd' || targetId === 'badgeHtml' || targetId === 'badgeRst';
}

function initializeBadgePage() {
    const toolSelect = document.getElementById('badgeTool');
    const toolSearch = document.getElementById('badgeToolSearch');
    const toolCount = document.getElementById('badgeToolCount');
    const directLink = document.getElementById('badgeDirectLink');
    const markdown = document.getElementById('badgeMd');
    const html = document.getElementById('badgeHtml');
    const rst = document.getElementById('badgeRst');
    const previewDark = document.getElementById('badgePreviewDark');
    const previewLight = document.getElementById('badgePreviewLight');
    const launchCopy = document.getElementById('badgeLaunchCopy');
    const shareX = document.getElementById('badgeShareX');
    const shareLi = document.getElementById('badgeShareLi');
    const ogLink = document.getElementById('badgeOgLink');
    const updateLink = document.getElementById('badgeUpdateLink');
    const variantButtons = [...document.querySelectorAll('[data-badge-variant]')];

    let activeVariant = 'featured';
    const allOptions = toolSelect
        ? [...toolSelect.options].map(option => ({
            value: option.value,
            label: option.textContent ?? '',
            name: option.dataset.name ?? '',
        }))
        : [];
    const nameBySlug = new Map(allOptions.map(opt => [opt.value, opt.name]));

    const updateVariantButtons = () => {
        for (const btn of variantButtons) {
            const isActive = btn.dataset.badgeVariant === activeVariant;
            btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
            btn.classList.toggle('border-gold/60', isActive);
            btn.classList.toggle('bg-gold/10', isActive);
            btn.classList.toggle('text-gold', isActive);
            btn.classList.toggle('font-semibold', isActive);
            btn.classList.toggle('border-border', !isActive);
            btn.classList.toggle('text-ink-secondary', !isActive);
        }
    };

    const updateSnippets = () => {
        const slug = toolSelect?.value ?? '';
        const name = nameBySlug.get(slug) ?? '';
        const variant = getBadgeVariant(activeVariant);
        const snippets = buildSnippets(slug, activeVariant);
        const kit = buildMakerShareKit({ name, slug });

        if (markdown) markdown.textContent = snippets.markdown;
        if (html) html.textContent = snippets.html;
        if (rst) rst.textContent = snippets.rst;
        if (directLink) directLink.textContent = buildBadgeShareUrl(slug);

        for (const img of [previewDark, previewLight]) {
            if (!img) continue;
            img.src = variant.path;
            img.width = variant.width;
            img.height = variant.height;
        }

        if (launchCopy) launchCopy.textContent = kit.postText;
        if (shareX) shareX.href = kit.xUrl;
        if (shareLi) shareLi.href = kit.linkedInUrl;
        if (ogLink) ogLink.href = kit.ogImageUrl;
        if (updateLink) updateLink.href = kit.updateIssueUrl;
    };

    if (toolSelect && typeof location !== 'undefined') {
        const available = allOptions.map(option => option.value);
        const preselected = resolvePreselectedSlug(location.search, available);
        if (preselected) toolSelect.value = preselected;
    }

    variantButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            activeVariant = btn.dataset.badgeVariant || 'featured';
            updateVariantButtons();
            updateSnippets();
        });
    });

    toolSearch?.addEventListener('input', () => {
        if (!toolSelect) return;
        const currentValue = toolSelect.value;
        const filtered = filterToolOptions(allOptions, toolSearch.value);
        toolSelect.innerHTML = '';
        for (const opt of filtered) {
            const el = document.createElement('option');
            el.value = opt.value;
            el.textContent = opt.label;
            el.dataset.name = opt.name;
            toolSelect.appendChild(el);
        }
        const matchCount = filtered.filter(opt => opt.value).length;
        if (toolCount) toolCount.textContent = `${matchCount} tool${matchCount === 1 ? '' : 's'}`;
        toolSelect.value = resolveNextSelectedSlug(currentValue, filtered);
        updateSnippets();
    });

    toolSelect?.addEventListener('change', updateSnippets);
    updateVariantButtons();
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
