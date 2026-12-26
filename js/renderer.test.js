import { beforeEach, describe, expect, test } from 'bun:test';
import { clearSelection, getSelected, toggleTool } from './compare-state.js';

let initRenderer;
let refreshVotingButtons;
let setVotingContext;

function makeEl(tag = 'div') {
    const classes = new Set();
    const listeners = {};

    return {
        tagName: tag.toUpperCase(),
        dataset: {},
        style: {},
        disabled: false,
        textContent: '',
        innerHTML: '',
        classList: {
            add: (...tokens) => tokens.forEach(token => classes.add(token)),
            remove: (...tokens) => tokens.forEach(token => classes.delete(token)),
            toggle: (token, force) => {
                if (force === undefined) {
                    classes.has(token) ? classes.delete(token) : classes.add(token);
                    return;
                }
                force ? classes.add(token) : classes.delete(token);
            },
            contains: (token) => classes.has(token)
        },
        addEventListener: (event, handler) => {
            listeners[event] = handler;
        },
        _trigger: (event, payload = {}) => {
            listeners[event]?.(payload);
        }
    };
}

function makeCompareRow(slug, toolName = slug, active = false) {
    const control = makeEl('button');
    control.dataset.slug = slug;
    control.setAttribute = (name, value) => {
        control[name] = value;
    };
    control.setAttribute('aria-pressed', String(active));
    const row = makeEl('div');
    row.dataset.slug = slug;
    row.dataset.toolName = toolName;
    row.dataset.compareRow = 'true';
    row.querySelector = (selector) => {
        if (selector === '.compare-toggle') return control;
        return null;
    };
    row.setAttribute = (name, value) => {
        row[name] = value;
    };

    control.closest = (selector) => selector === '.compare-toggle' ? control : null;
    row._control = control;

    return row;
}

function makeGrid() {
    const listeners = {};
    const state = {
        rows: [],
        zapButtons: []
    };

    return {
        addEventListener: (event, handler) => {
            listeners[event] = handler;
        },
        _trigger: (event, payload) => {
            listeners[event]?.(payload);
        },
        querySelectorAll: (selector) => {
            if (selector === '[data-compare-row]') return state.rows;
            if (selector === '.zap-btn[data-tool-id]') return state.zapButtons;
            return [];
        },
        querySelector: (selector) => {
            const slugMatch = selector.match(/\[data-slug="([^"]+)"\]/);
            if (selector.startsWith('[data-compare-row]') && slugMatch) {
                return state.rows.find((row) => row.dataset.slug === slugMatch[1]) ?? null;
            }
            return null;
        },
        _state: state
    };
}

describe('renderer', () => {
    let bar;
    let countText;
    let rootStyles;
    let resizeCallback;
    let observedResizeTarget;
    let thumbnails;
    let compareBtn;
    let clearBtn;
    let grid;

    beforeEach(() => {
        clearSelection();
        process.env.ENABLE_VOTING = 'true';
        rootStyles = new Map();
        resizeCallback = null;
        observedResizeTarget = null;
        global.ResizeObserver = class {
            constructor(callback) {
                resizeCallback = callback;
            }
            observe(target) {
                observedResizeTarget = target;
            }
            disconnect() {}
        };

        bar = makeEl('div');
        countText = makeEl('span');
        thumbnails = makeEl('div');
        compareBtn = makeEl('button');
        clearBtn = makeEl('button');
        grid = makeGrid();

        const elements = {
            compareFloatingBar: bar,
            compareCountText: countText,
            compareThumbnails: thumbnails,
            compareBtn,
            clearCompareBtn: clearBtn
        };

        global.document = {
            documentElement: {
                style: {
                    setProperty: (name, value) => rootStyles.set(name, value)
                }
            },
            getElementById: (id) => elements[id] ?? null,
            querySelector: () => null
        };

        global.window = {
            location: { href: '' },
            innerWidth: 1280
        };
    });

    test('refreshes favorite buttons through injected context during hydration', async () => {
        const renderer = await import(`./renderer.js?test=${Date.now()}`);
        let refreshedRoot = null;
        renderer.initRenderer(grid);
        renderer.setFavoriteContext({
            refreshFavoriteButtons: (root) => { refreshedRoot = root; },
        });

        renderer.hydrateGrid([]);

        expect(refreshedRoot).toBe(grid);
    });

    test('refreshes follow buttons through injected context during hydration', async () => {
        const renderer = await import(`./renderer.js?test=${Date.now()}`);
        let refreshedRoot = null;
        renderer.initRenderer(grid);
        renderer.setFavoriteContext({
            refreshFollowButtons: (root) => { refreshedRoot = root; },
        });

        renderer.hydrateGrid([]);

        expect(refreshedRoot).toBe(grid);
    });

    test('updates compare bar through the real delegated click handler', async () => {
        ({ initRenderer, refreshVotingButtons, setVotingContext } = await import(`./renderer.js?test=${Date.now()}`));
        initRenderer(grid);

        const row = makeCompareRow('cursor', 'Cursor');
        grid._state.rows = [row];
        // Click lands on the compare button itself
        const target = row._control;

        grid._trigger('click', {
            target,
            preventDefault: () => {}
        });

        expect(getSelected()).toEqual(['cursor']);
        expect(row.classList.contains('compare-row-selected')).toBe(true);
        expect(row._control['aria-pressed']).toBe('true');
        expect(bar.style.translate).toBe('0 0');
        expect(bar.dataset.visible).toBe('true');
        expect(countText.textContent).toBe('1 of 3 selected');
        expect(thumbnails.innerHTML).toContain('Cursor');
        expect(compareBtn.disabled).toBe(true);
    });

    test('updates the chat inset when the compare bar resizes and clears', async () => {
        ({ initRenderer } = await import(`./renderer.js?test=${Date.now()}`));
        initRenderer(grid);
        bar.offsetHeight = 132;

        const row = makeCompareRow('cursor', 'Cursor');
        grid._state.rows = [row];
        grid._trigger('click', {
            target: row._control,
            preventDefault: () => {}
        });

        expect(rootStyles.get('--compare-bar-h')).toBe('132px');
        expect(observedResizeTarget).toBe(bar);

        bar.offsetHeight = 180;
        resizeCallback?.();
        expect(rootStyles.get('--compare-bar-h')).toBe('180px');

        clearBtn._trigger('click');
        expect(rootStyles.get('--compare-bar-h')).toBe('0px');
    });

    test('clicking the row body navigates to the tool page without selecting', async () => {
        ({ initRenderer, refreshVotingButtons, setVotingContext } = await import(`./renderer.js?test=${Date.now()}`));
        initRenderer(grid);

        const row = makeCompareRow('cursor', 'Cursor');
        grid._state.rows = [row];
        const target = makeEl('span');
        target.closest = (selector) => {
            if (selector === '[data-compare-row]') return row;
            return null;
        };

        grid._trigger('click', {
            target,
            preventDefault: () => {}
        });

        expect(window.location.href).toBe('/tools/cursor');
        expect(getSelected()).toEqual([]);
        expect(row.classList.contains('compare-row-selected')).toBe(false);
        expect(bar.style.translate).not.toBe('0 0');
    });

    test('clicking a link inside a row is left to default behaviour', async () => {
        ({ initRenderer, refreshVotingButtons, setVotingContext } = await import(`./renderer.js?test=${Date.now()}`));
        initRenderer(grid);

        const row = makeCompareRow('cursor', 'Cursor');
        grid._state.rows = [row];
        const link = makeEl('a');
        link.closest = (selector) => {
            if (selector === 'a, button') return link;
            if (selector === '[data-compare-row]') return row;
            return null;
        };

        grid._trigger('click', {
            target: link,
            preventDefault: () => {}
        });

        expect(window.location.href).toBe('');
        expect(getSelected()).toEqual([]);
    });

    test('clear button removes active selections through the renderer handler', async () => {
        ({ initRenderer, refreshVotingButtons, setVotingContext } = await import(`./renderer.js?test=${Date.now()}`));
        initRenderer(grid);

        const cursorRow = makeCompareRow('cursor', 'Cursor', true);
        const windsurfRow = makeCompareRow('windsurf', 'Windsurf', true);
        grid._state.rows = [cursorRow, windsurfRow];

        toggleTool('cursor');
        toggleTool('windsurf');

        clearBtn._trigger('click');

        expect(getSelected()).toEqual([]);
        expect(cursorRow.classList.contains('compare-row-selected')).toBe(false);
        expect(windsurfRow.classList.contains('compare-row-selected')).toBe(false);
        expect(cursorRow._control.classList.contains('active')).toBe(false);
        expect(windsurfRow._control.classList.contains('active')).toBe(false);
        expect(cursorRow._control['aria-pressed']).toBe('false');
        expect(windsurfRow._control['aria-pressed']).toBe('false');
        expect(bar.style.translate).toBe('0 100%');
        expect(bar.dataset.visible).toBe('false');
        expect(compareBtn.disabled).toBe(true);
    });

    test('compare button navigates using the selected slugs', async () => {
        ({ initRenderer, refreshVotingButtons, setVotingContext } = await import(`./renderer.js?test=${Date.now()}`));
        initRenderer(grid);

        toggleTool('cursor');
        toggleTool('windsurf');

        compareBtn._trigger('click');

        expect(window.location.href).toBe('/compare?tools=cursor,windsurf');
    });

    test('refreshVotingButtons re-renders vote buttons with live auth context', async () => {
        ({ initRenderer, refreshVotingButtons, setVotingContext } = await import(`./renderer.js?test=${Date.now()}`));
        initRenderer(grid);

        const voteButton = {
            dataset: {
                toolId: 'anysphere-cursor',
                toolName: 'Cursor'
            },
            outerHTML: ''
        };
        grid._state.zapButtons = [voteButton];

        setVotingContext({
            getVoteCount: () => 42,
            isAuthenticated: () => true
        });

        refreshVotingButtons();

        expect(voteButton.outerHTML).toContain('Zap this tool!');
        expect(voteButton.outerHTML).toContain('42');
        expect(voteButton.outerHTML).toContain('data-tool-id="anysphere-cursor"');
    });

    test('refreshVotingButtons falls back to signed-out state when auth is false', async () => {
        ({ initRenderer, refreshVotingButtons, setVotingContext } = await import(`./renderer.js?test=${Date.now()}`));
        initRenderer(grid);

        const voteButton = {
            dataset: {
                toolId: 'codeium-windsurf',
                toolName: 'Windsurf'
            },
            outerHTML: ''
        };
        grid._state.zapButtons = [voteButton];

        setVotingContext({
            getVoteCount: () => 7,
            isAuthenticated: () => false
        });

        refreshVotingButtons();

        expect(voteButton.outerHTML).toContain('Sign in free to zap');
        expect(voteButton.outerHTML).toContain('7');
        expect(voteButton.outerHTML).toContain('data-tool-name="Windsurf"');
    });

    test('refreshVotingButtons keeps the snapshot until counts load, then trusts a missing entry', async () => {
        ({ initRenderer, refreshVotingButtons, setVotingContext } = await import(`./renderer.js?test=${Date.now()}`));
        initRenderer(grid);
        const button = () => ({
            dataset: { toolId: 'zedindustries-zed', toolName: 'Zed' },
            querySelector: () => ({ textContent: '1,024' }),
            outerHTML: ''
        });
        let loaded = false;
        setVotingContext({ getVoteCount: () => 0, hasLoadedVoteCounts: () => loaded, isAuthenticated: () => false });

        const before = button();
        grid._state.zapButtons = [before];
        refreshVotingButtons();
        expect(before.outerHTML).toContain('>1,024</span>');

        loaded = true;
        const after = button();
        grid._state.zapButtons = [after];
        refreshVotingButtons();
        expect(after.outerHTML).toContain('>0</span>');
    });
});
