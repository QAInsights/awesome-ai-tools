/** Site search and menu dialog (src/components/NavIsland.astro). */
import { isSearchShortcutEvent } from './modules/search-shortcut.js';
import { compareHref, loadSearchIndex, matchRank, matchupsFor, parseVersus, searchTools } from './site-search-index.js';
import { createToolLogo, watchLogos } from './tool-logo.js';

const MAX_TOOLS = 6;
const MAX_PAGES = 4;

export function initSiteSearch(doc = document) {
    const dialog = doc.getElementById('siteSearch');
    const input = doc.getElementById('siteSearchInput');
    const results = doc.getElementById('siteSearchResults');
    const opener = doc.querySelector('[data-site-search-open]');
    if (!dialog || !input || !results || !opener) return;

    const links = dialog.querySelector('[data-site-search-links]');
    const status = dialog.querySelector('[data-site-search-status]');
    const labels = dialog.querySelector('[data-site-search-labels]').dataset;
    const ads = [...dialog.querySelectorAll('[data-house-ad]')];
    const pages = [...dialog.querySelectorAll('a[data-page]')];
    const prefix = doc.documentElement.lang === 'zh-Hans' ? '/zh' : '';
    let index = null;
    let failed = false;
    let active = -1;

    if (/Mac|iPhone|iPad/.test(navigator.platform)) dialog.ownerDocument.querySelector('[data-site-search-kbd]').textContent = '⌘K';

    function rotateAd() {
        const current = ads.findIndex(ad => !ad.hidden);
        const next = (current + 1 + Math.floor(Math.random() * (ads.length - 1))) % ads.length;
        ads.forEach((ad, position) => { ad.hidden = position !== next; });
    }

    function open() {
        if (dialog.open) return;
        if (ads.length > 1) rotateAd();
        input.value = '';
        render();
        dialog.showModal();
        input.focus();
        loadSearchIndex().then(value => { index = value; failed = false; }, () => { failed = true; }).then(render);
    }

    function heading(text) {
        const node = doc.createElement('p');
        node.className = 'ss-heading';
        node.setAttribute('role', 'presentation');
        node.textContent = text;
        return node;
    }

    function option(href, visuals, label, note = '') {
        const link = doc.createElement('a');
        link.href = href;
        link.className = 'ss-option';
        link.setAttribute('role', 'option');
        link.tabIndex = -1;
        const media = doc.createElement('span');
        media.className = 'ss-media';
        media.append(...visuals);
        const name = doc.createElement('b');
        name.textContent = label;
        link.append(media, name);
        if (note) {
            const small = doc.createElement('small');
            small.textContent = note;
            link.append(small);
        }
        return link;
    }

    const toolOption = tool => option(`${prefix}/tools/${tool.slug}`, [createToolLogo(tool)], tool.name, tool.category);
    const versusOption = (a, b) => option(compareHref(index, a.slug, b.slug), [createToolLogo(a), createToolLogo(b)], `${a.name} vs ${b.name}`, b.category);

    function pageOption(page) {
        const icon = page.querySelector('svg').cloneNode(true);
        const link = option(page.getAttribute('href'), [icon], page.textContent.trim());
        if (page.target) {
            link.target = page.target;
            link.rel = page.rel;
        }
        return link;
    }

    function findPages(query) {
        return pages
            .map(page => {
                const label = matchRank(page.textContent.trim(), query);
                return { page, rank: label >= 0 ? label : matchRank(page.dataset.keywords ?? '', query) >= 0 ? 4 : -1 };
            })
            .filter(entry => entry.rank >= 0)
            .sort((a, b) => a.rank - b.rank)
            .slice(0, MAX_PAGES)
            .map(entry => entry.page);
    }

    function setActive(next) {
        const options = [...results.querySelectorAll('[role="option"]')];
        active = options.length ? (next + options.length) % options.length : -1;
        options.forEach((node, position) => {
            node.id = `site-search-option-${position}`;
            node.setAttribute('aria-selected', String(position === active));
        });
        if (active < 0) input.removeAttribute('aria-activedescendant');
        else {
            input.setAttribute('aria-activedescendant', options[active].id);
            options[active].scrollIntoView({ block: 'nearest' });
        }
    }

    function render() {
        const query = input.value.trim();
        const searching = Boolean(query);
        links.hidden = searching;
        results.hidden = !searching;
        input.setAttribute('aria-expanded', String(searching));
        results.replaceChildren();
        if (!searching) {
            status.textContent = '';
            setActive(-1);
            return;
        }

        const versus = index && parseVersus(index, query);
        if (versus) {
            const { tool, rest } = versus;
            const opponents = rest ? searchTools(index, rest, MAX_TOOLS, tool.slug) : matchupsFor(index, tool.slug, MAX_TOOLS);
            if (opponents.length) results.append(heading(labels.compare), ...opponents.map(other => versusOption(tool, other)));
        } else {
            const foundPages = findPages(query.toLowerCase());
            const foundTools = index ? searchTools(index, query, foundPages.length ? 4 : MAX_TOOLS) : [];
            const strongPage = foundPages.some(page => matchRank(page.textContent.trim(), query.toLowerCase()) === 0);
            const toolRows = foundTools.length ? [heading(labels.tools), ...foundTools.map(toolOption)] : [];
            const pageRows = foundPages.length ? [heading(labels.pages), ...foundPages.map(pageOption)] : [];
            results.append(...(strongPage ? [...pageRows, ...toolRows] : [...toolRows, ...pageRows]));
        }
        status.textContent = labels.count.replace('{n}', String(results.querySelectorAll('[role="option"]').length));
        if (failed) results.append(heading(labels.error));
        if (!versus) {
            const icon = links.querySelector('svg').cloneNode(true);
            results.append(option(`${prefix}/tools?q=${encodeURIComponent(query)}`, [icon], `${labels.all}: ${query}`));
        }
        watchLogos(results);
        setActive(0);
    }

    opener.addEventListener('click', open);
    dialog.querySelector('[data-site-search-close]').addEventListener('click', () => dialog.close());
    // Light dismiss for browsers without closedby support.
    dialog.addEventListener('click', event => {
        if (event.target === dialog || event.target.closest('a')) dialog.close();
    });
    input.addEventListener('input', render);
    input.addEventListener('keydown', event => {
        if (event.isComposing) return;
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            if (results.hidden) return;
            event.preventDefault();
            setActive(active + (event.key === 'ArrowDown' ? 1 : -1));
        } else if (event.key === 'Enter') {
            const selected = results.querySelector('[aria-selected="true"]');
            if (!selected) {
                if (!input.value.trim()) event.preventDefault();
                return;
            }
            event.preventDefault();
            selected.click();
        }
    });
    doc.addEventListener('keydown', event => {
        if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'k') {
            event.preventDefault();
            if (dialog.open) dialog.close();
            else open();
        } else if (!doc.getElementById('searchInput') && isSearchShortcutEvent(event)) {
            event.preventDefault();
            open();
        }
    });
}
