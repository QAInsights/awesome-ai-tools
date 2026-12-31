/** Home page behaviour: tabs, live zap order and the compare picker (HomePage.astro). */
import { createZapButtonHtml } from './renderer.js';
import { compareHref, loadSearchIndex, matchupsFor, searchTools } from './site-search-index.js';
import { createToolLogo, watchLogos } from './tool-logo.js';
import { getVoteCount, getVoteCounts, hasLoadedVoteCounts } from './voting.js';

const localePrefix = () => (document.documentElement.lang === 'zh-Hans' ? '/zh' : '');
const zapId = ({ company, name }) => [company, name].map(value => value.toLowerCase().replace(/[^a-z0-9]/g, '')).join('-');

/** True when the rendered rows may no longer be the live top list. */
export function isOrderStale(shownIds, counts) {
    const shown = shownIds.map(id => counts[id] || 0);
    if (shown.some((count, i) => i > 0 && count > shown[i - 1])) return true;
    const lowest = shown.at(-1) ?? 0;
    const visible = new Set(shownIds);
    return Object.entries(counts).some(([id, count]) => count > lowest && !visible.has(id));
}

export function topByZaps(tools, countOf, limit) {
    return tools
        .map(tool => ({ tool, count: countOf(zapId(tool)) }))
        .sort((a, b) => b.count - a.count)
        .slice(0, limit)
        .map(entry => entry.tool);
}

function initTabs() {
    const tabs = [...document.querySelectorAll('[data-home-tabs] [role="tab"]')];
    const select = tab => tabs.forEach(item => {
        const selected = item === tab;
        item.setAttribute('aria-selected', String(selected));
        item.tabIndex = selected ? 0 : -1;
        document.getElementById(item.getAttribute('aria-controls')).hidden = !selected;
    });
    tabs.forEach((tab, i) => {
        tab.addEventListener('click', () => select(tab));
        tab.addEventListener('keydown', event => {
            const target = {
                ArrowRight: tabs[(i + 1) % tabs.length],
                ArrowLeft: tabs[(i - 1 + tabs.length) % tabs.length],
                Home: tabs[0],
                End: tabs.at(-1),
            }[event.key];
            if (!target) return;
            event.preventDefault();
            select(target);
            target.focus();
        });
    });
}

function fillRow(row, tool) {
    row.dataset.homeTool = tool.slug;
    row.querySelector('[data-tool-logo]').replaceWith(createToolLogo(tool));
    const name = row.querySelector('.hm-tool-name');
    name.textContent = tool.name;
    name.href = `${localePrefix()}/tools/${tool.slug}`;
    const pill = row.querySelector('.hm-pill');
    pill.textContent = tool.category;
    pill.href = `${localePrefix()}/category/${tool.categorySlug}`;
    row.querySelector('.hm-tool-company').textContent = tool.company;
    const compare = row.querySelector('[data-compare-tool]');
    compare.setAttribute('aria-label', `${compare.textContent} ${tool.name}`);
    compare.dataset.compareTool = tool.slug;
    // A pending vote keeps a reference to its button, so never reuse one for another tool.
    row.querySelector('.zap-btn').outerHTML = createZapButtonHtml(zapId(tool), tool.name, getVoteCount(zapId(tool))).trim();
}

async function syncZapOrder() {
    if (!hasLoadedVoteCounts()) return;
    const counts = getVoteCounts();
    const rows = [...document.querySelectorAll('[data-home-list="zapped"] > li')];
    if (!isOrderStale(rows.map(row => row.querySelector('.zap-btn').dataset.toolId), counts)) return;
    const index = await loadSearchIndex();
    topByZaps(index.tools, getVoteCount, rows.length).forEach((tool, i) => {
        if (rows[i].dataset.homeTool !== tool.slug) fillRow(rows[i], tool);
    });
    watchLogos();
}

function initPicker() {
    const dialog = document.getElementById('comparePicker');
    const input = dialog.querySelector('input');
    const list = dialog.querySelector('[data-picker-list]');
    const status = dialog.querySelector('[data-picker-status]');
    const title = document.getElementById('comparePickerTitle');
    const slots = [...document.querySelectorAll('[data-versus-slot]')];
    let index = null;
    let choice = null;

    function pick(tool) {
        if (choice.slot === undefined) {
            window.location.href = compareHref(index, choice.other, tool.slug);
            return;
        }
        const slot = slots[choice.slot];
        slot.dataset.slug = tool.slug;
        slot.querySelector('b').textContent = tool.name;
        slot.querySelector('[data-tool-logo]').replaceWith(createToolLogo(tool));
        watchLogos(slot);
        document.querySelector('[data-versus-go]').href = compareHref(index, slots[0].dataset.slug, slots[1].dataset.slug);
        dialog.close();
    }

    function render() {
        if (!index) return;
        const query = input.value.trim();
        const tools = query ? searchTools(index, query, 6, choice.other) : matchupsFor(index, choice.other);
        status.textContent = !tools.length ? dialog.dataset.empty : query ? dialog.dataset.matches : dialog.dataset.popular;
        list.replaceChildren(...tools.map(tool => {
            const button = document.createElement('button');
            button.type = 'button';
            const name = document.createElement('b');
            name.textContent = tool.name;
            const category = document.createElement('small');
            category.textContent = tool.category;
            button.append(createToolLogo(tool), name, category);
            button.addEventListener('click', () => pick(tool));
            return button;
        }));
        watchLogos(list);
    }

    async function open(next, otherName) {
        choice = next;
        title.textContent = dialog.dataset.titleVersus.replace('{name}', () => otherName);
        input.value = '';
        status.textContent = '';
        list.replaceChildren();
        dialog.showModal();
        try {
            index = await loadSearchIndex();
            render();
        } catch {
            status.textContent = dialog.dataset.error;
        }
    }

    document.getElementById('homeTools').addEventListener('click', event => {
        const button = event.target.closest('[data-compare-tool]');
        if (button) open({ other: button.dataset.compareTool }, button.closest('li').querySelector('.hm-tool-name').textContent);
    });
    slots.forEach((slot, i) => slot.addEventListener('click', () => {
        const other = slots[1 - i];
        open({ other: other.dataset.slug, slot: i }, other.querySelector('b').textContent);
    }));
    input.addEventListener('input', render);
    input.addEventListener('keydown', event => {
        if (event.key !== 'Enter' || event.isComposing || !input.value.trim()) return;
        event.preventDefault();
        list.querySelector('button')?.click();
    });
    dialog.addEventListener('click', event => {
        if (event.target === dialog || event.target.closest('[data-picker-close]')) dialog.close();
    });
}

export function localIsoDate(now = new Date()) {
    const pad = value => String(value).padStart(2, '0');
    return `${String(now.getFullYear()).padStart(4, '0')}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function refreshCalendarNextUp(list, now = new Date(), limit = 3) {
    if (!list) return 0;
    const today = localIsoDate(now);
    let shown = 0;
    for (const item of list.querySelectorAll('li[data-start]')) {
        const start = item.dataset.start;
        const end = item.dataset.end || start;
        const isPast = !start || end < today;
        item.hidden = isPast || shown >= limit;
        if (!item.hidden) shown++;
    }
    list.hidden = shown === 0;
    return shown;
}

if (typeof document !== 'undefined' && document.getElementById('homeTools')) {
    initTabs();
    initPicker();
    watchLogos();
    refreshCalendarNextUp(document.querySelector('[data-calendar-next-up]'));
    document.addEventListener('votes:loaded', () => {
        syncZapOrder().catch(error => console.warn('[home] zap order not refreshed:', error));
    });
}
