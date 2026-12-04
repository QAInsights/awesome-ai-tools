import { filterTools, renderTools } from '../renderer.js';

const TYPING_TAGS = new Set(['input', 'textarea', 'select']);

function isTypingTarget(target) {
    return Boolean(target?.isContentEditable || TYPING_TAGS.has(target.tagName?.toLowerCase()));
}

function hasTypingTarget(target) {
    if (!target) return false;
    if (isTypingTarget(target)) return true;
    return hasTypingTarget(target.shadowRoot?.activeElement);
}

export function isSearchShortcutEvent(event) {
    if (!event || event.key !== '/') return false;
    if (event.ctrlKey || event.metaKey || event.altKey) return false;
    if (event.defaultPrevented) return false;

    const target = event.target;
    if (!target) return true;
    // Shadow DOM retargets events to their host, so inspect the composed path first.
    if (typeof event.composedPath === 'function' && event.composedPath().some(isTypingTarget)) return false;
    return !hasTypingTarget(target);
}

function cleanCategoryName(name) {
    return name.replace(/[\u2700-\u27BF]|[\uD800-\uDBFF][\uDC00-\uDFFF]|[\u2600-\u26FF]|[\uFE00-\uFE0F]/g, '').trim();
}

export function formatFilterStatus(query, category, shown) {
    if (!query && !category) return '';
    return [query && `“${query}”`, category, `${shown} tools`].filter(Boolean).join(' · ');
}

export function initFilterManager(config) {
    const { toolsData, categories, onFilter, getTools = async () => toolsData } = config;
    let currentCategory = 'all';
    let currentCategoryLabel = null;

    const searchInput = document.getElementById('searchInput');
    const searchClear = document.getElementById('searchClear');
    const resultCount = document.getElementById('resultCount');
    const filtersContainer = document.getElementById('categoryFilters');
    const accordionBtn = document.getElementById('filterAccordionBtn');
    const accordionContent = document.getElementById('filterAccordion');
    const activeFilterBadge = document.getElementById('activeFilterBadge');

    let latestFilter = 0;
    async function filterAndRender() {
        const request = ++latestFilter;
        const tools = await getTools(filterAndRender);
        if (!tools || request !== latestFilter) return;
        const searchQuery = (searchInput?.value || '').trim();
        const searchVal = searchQuery.toLowerCase();
        const filtered = filterTools(tools, currentCategory, searchVal);
        renderTools(filtered);
        updateResultCount(filtered.length, tools.length);
        updateSearchUrl(searchVal);
        
        // Update clear button visibility
        if (searchClear) {
            searchClear.classList.toggle('visible', searchVal.length > 0);
        }

        if (onFilter) onFilter(filtered);
        const query = searchQuery;
        const category = currentCategory === 'all' ? null : currentCategoryLabel;
        document.dispatchEvent(new CustomEvent('directory:filtered', {
            detail: {
                query,
                category,
                shown: filtered.length,
                total: tools.length,
                label: formatFilterStatus(query, category, filtered.length),
            },
        }));
    }

    function updateResultCount(shown, total) {
        if (!resultCount) return;
        if (shown === 0) {
            resultCount.textContent = '0 results';
            resultCount.classList.remove('hidden');
        } else if (shown === total) {
            resultCount.textContent = `${total} tools`;
            resultCount.classList.add('hidden');
        } else {
            resultCount.textContent = `${shown} tools found`;
            resultCount.classList.remove('hidden');
        }
    }

    function updateSearchUrl(searchVal) {
        const url = new URL(window.location);
        if (searchVal) {
            url.searchParams.set('q', searchVal);
        } else {
            url.searchParams.delete('q');
        }
        window.history.replaceState({}, '', url);
    }

    let cardsRendered = false;

    async function ensureCategoryCards() {
        if (cardsRendered || !filtersContainer) return;
        const tools = await getTools(ensureCategoryCards);
        if (!tools || cardsRendered) return;
        cardsRendered = true;
        filtersContainer.innerHTML = '';
        filtersContainer.className = 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4';

        const fragment = document.createDocumentFragment();
        const allCard = createCategoryCard('all', 'All Categories', tools.length, tools.slice(0, 3));
        allCard.classList.add('active');
        fragment.appendChild(allCard);

        (categories ?? new Set(tools.map(t => t.category))).forEach(cat => {
            const categoryTools = tools.filter(t => t.category === cat);
            const card = createCategoryCard(cat, cat, categoryTools.length, categoryTools.slice(0, 3));
            fragment.appendChild(card);
        });
        filtersContainer.appendChild(fragment);
    }

    function renderFilters() {
        if (!filtersContainer || !accordionBtn) return;

        // Toggle logic
        accordionBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            const isHidden = accordionContent.classList.contains('hidden');
            
            // Close other popups (managed via app.js or specific events)
            const userMenuPopup = document.getElementById('userMenuPopup');
            if (userMenuPopup) userMenuPopup.classList.add('hidden');
            
            accordionContent.classList.toggle('hidden');
            accordionBtn.classList.toggle('active', isHidden);
            if (isHidden) await ensureCategoryCards();
        });

        // Close on click outside
        document.addEventListener('click', (e) => {
            if (
                accordionContent
                && !accordionContent.classList.contains('hidden')
                && !accordionContent.contains(e.target)
                && !accordionBtn.contains(e.target)
            ) {
                accordionContent.classList.add('hidden');
                accordionBtn.classList.remove('active');
            }
        });
    }

    function createCategoryCard(slug, name, count, previewTools) {
        const card = document.createElement('div');
        card.className = `category-card group cursor-pointer p-5 rounded-2xl border border-[#222] bg-[#0d0d0d] hover:bg-[#151515] hover:border-[#444] transition-all duration-300 flex flex-col justify-between min-h-[140px] ${currentCategory === slug ? 'active' : ''}`;
        card.dataset.category = slug;

        const cleanName = cleanCategoryName(name);

        card.innerHTML = `
            <div class="mb-4">
                <h4 class="text-white font-semibold text-[16px] leading-snug group-hover:text-blue-400 transition-colors">${cleanName}</h4>
            </div>
            <div class="flex items-center justify-between">
                <div class="flex -space-x-2">
                    ${previewTools.map(t => {
                        try {
                            const domain = new URL(t.url).hostname;
                            return `<div class="w-8 h-8 rounded-full border-2 border-[#0d0d0d] bg-white overflow-hidden shadow-lg">
                                <img src="https://www.google.com/s2/favicons?domain=${domain}&sz=64" loading="lazy" decoding="async" class="w-full h-full object-cover" alt="" onerror="this.parentElement.innerHTML='<div class=\\'w-full h-full flex items-center justify-center text-[10px] text-black font-bold\\'>${t.name[0]}</div>'">
                            </div>`;
                        } catch(e) { return ''; }
                    }).join('')}
                </div>
                <div class="font-mono text-[11px] text-[#525252] group-hover:text-[#a3a3a3] transition-colors bg-[#1a1a1a] px-2 py-1 rounded-md">
                    +${count} tools
                </div>
            </div>
        `;

        card.addEventListener('click', () => {
            document.querySelectorAll('.category-card').forEach(c => c.classList.remove('active'));
            card.classList.add('active');
            currentCategory = slug;
            currentCategoryLabel = slug === 'all' ? null : cleanName;
            filterAndRender();
            
            if (slug === 'all') {
                activeFilterBadge?.classList.add('hidden');
            } else {
                if (activeFilterBadge) {
                    activeFilterBadge.textContent = count;
                    activeFilterBadge.classList.remove('hidden');
                }
            }

            document.getElementById('toolGrid')?.scrollTo({ top: 0, behavior: 'smooth' });
            accordionContent?.classList.add('hidden');
            accordionBtn?.classList.remove('active');
            document.dispatchEvent(new CustomEvent('nav-island:close'));
        });

        return card;
    }

    // Bind event listeners
    if (searchInput) {
        searchInput.addEventListener('input', filterAndRender);
        document.addEventListener('keydown', (e) => {
            if (!isSearchShortcutEvent(e)) return;
            e.preventDefault();
            document.dispatchEvent(new CustomEvent('nav-island:open'));
            searchInput.focus();
            searchInput.select?.();
        });
    }
    if (searchClear) {
        searchClear.addEventListener('click', () => {
            searchInput.value = '';
            searchInput.focus();
            filterAndRender();
        });
    }

    return { renderFilters, filterAndRender };
}
