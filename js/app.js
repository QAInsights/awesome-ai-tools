/**
 * Main application entry point
 * AI IDEs & Coding Assistants - Tool Registry
 */

import './add-to-stack.js';
import { initializeStackShare } from './stack-share.js';
import { initializeNewsSubscribe } from './news-subscribe.js';
import { initRenderer, hydrateGrid, loadBatch, updateSentinel, setFavoriteContext, setVotingContext, refreshVotingButtons } from './renderer.js';
import { authAttribution } from './auth-attribution.js';
import { CollapsedSidebar } from './collapsed-sidebar.js';
import { initGradientSelection } from './gradient-selection.js';
import { initFilterManager } from './modules/filter-manager.js';
import { initUiManager } from './modules/ui-manager.js';
import { initSortManager } from './modules/sort-manager.js';
import { createCatalogLoader } from './home-catalog.js';
import { initializeTopPickAlert } from './top-pick-alert.js';

document.addEventListener('DOMContentLoaded', async () => {
    const topPickAlert = document.querySelector('[data-top-pick-alert]');
    const topPickFollow = topPickAlert?.querySelector('[data-follow-placement]');
    if (topPickAlert) initializeTopPickAlert(topPickAlert);
    initializeStackShare();
    initializeNewsSubscribe();
    initGradientSelection();
    const grid = document.getElementById('toolGrid');
    const searchInput = document.getElementById('searchInput');
    
    let syncContinuation = () => {};
    let collapsedSidebar = new CollapsedSidebar('iconSidebar', {
        onExpand: () => document.getElementById('openSidebarDesktop')?.click(),
        onSearchClick: () => {
            document.getElementById('openSidebarDesktop')?.click();
            setTimeout(() => document.getElementById('searchInput')?.focus(), 300);
        },
        onSignInClick: () => authAttribution.open('sidebar'),
        onUserClick: () => document.getElementById('userProfileBtn')?.click()
    });

    const ENABLE_VOTING = process.env.ENABLE_VOTING === 'true';

    // 1. Initialize UI (Sidebar, Version, Year)
    initUiManager();

    // 2. Initialize the server-rendered grid
    if (grid) {
        const catalog = createCatalogLoader();
        const errorStatus = document.getElementById('catalogError');
        let retry;
        async function getTools(onRetry) {
            retry = onRetry;
            if (errorStatus) errorStatus.hidden = true;
            try {
                return await catalog();
            } catch {
                if (errorStatus) errorStatus.hidden = false;
                return null;
            }
        }
        document.getElementById('catalogRetry')?.addEventListener('click', () => retry?.());

        initRenderer(grid);
        setVotingContext();
        hydrateGrid();
        
        // 3. Initialize Filters & Sort
        const filterManager = initFilterManager({ getTools });
        filterManager.renderFilters();

        initSortManager({
            onSort: () => filterManager.filterAndRender()
        });

        // Handle initial search from URL
        const urlParams = new URLSearchParams(window.location.search);
        if (urlParams.has('q')) {
            searchInput.value = urlParams.get('q');
            void filterManager.filterAndRender();
        }

        let signedIn = false;
        function canContinue() {
            return signedIn && !urlParams.has('q') && grid.hasAttribute('data-ssr');
        }
        async function continueGrid() {
            if (!canContinue()) return;
            const tools = await getTools(continueGrid);
            if (!tools || !canContinue()) return;
            hydrateGrid(tools);
            loadBatch();
        }
        syncContinuation = user => {
            if (signedIn === Boolean(user)) return;
            signedIn = Boolean(user);
            if (!grid.hasAttribute('data-ssr')) return;
            if (canContinue()) updateSentinel(continueGrid);
            else updateSentinel(null, false);
        };
    }

    // 4. Defer auth/voting to improve first interactivity
    let syncVotingUi = () => {};
    let syncFavoritesUi = () => {};
    let syncFollowsUi = () => {};

    const deferredBootstrap = async () => {
        const [{ initAuthManager }, { initVoting, getVoteCount, hasLoadedVoteCounts }, favorites, follows] = await Promise.all([
            import('./modules/auth-manager.js'),
            import('./voting.js'),
            import('./favorites.js'),
            import('./follows.js')
        ]);

        const syncSignedOutOnly = user => {
            document.documentElement?.toggleAttribute?.('data-member', Boolean(user));
            document.querySelectorAll('[data-signed-out-only]').forEach(el => {
                el.hidden = Boolean(user);
            });
        };

        const authManager = initAuthManager({
            collapsedSidebar,
            onStateChange: user => {
                syncSignedOutOnly(user);
                syncContinuation(user);
                syncVotingUi();
                void syncFavoritesUi(user);
                void syncFollowsUi(user);
            }
        });
        await authManager.initializeAuth();

        // Deep-link from tool pages: /?signin=1 opens the sign-in modal,
        // then strip the param so a refresh doesn't reopen it
        const signinParams = new URLSearchParams(window.location.search);
        if (signinParams.has('signin')) {
            authAttribution.open(authAttribution.current());
            signinParams.delete('signin');
            const qs = signinParams.toString();
            window.history.replaceState(null, '', window.location.pathname + (qs ? `?${qs}` : ''));
        }

        const { auth } = await import('./auth.js');
        syncSignedOutOnly(auth.getCurrentUser());
        syncContinuation(auth.getCurrentUser());
        favorites.initFavorites({
            isAuthenticated: () => auth.isAuthenticated(),
            onUnauthorized: () => auth.signOut(),
            onToggle: added => {
                if (!added) void follows.loadFollows();
            },
        });
        follows.initFollows({
            isAuthenticated: () => auth.isAuthenticated(),
            onUnauthorized: () => auth.signOut(),
            onToggle: added => {
                if (added) void favorites.loadFavorites();
            },
        });
        setFavoriteContext({
            refreshFavoriteButtons: favorites.refreshFavoriteButtons,
            refreshFollowButtons: follows.refreshFollowButtons,
        });
        syncVotingUi = () => {
            setVotingContext({
                getVoteCount,
                hasLoadedVoteCounts,
                isAuthenticated: () => auth.isAuthenticated()
            });
            refreshVotingButtons();
        };
        syncFavoritesUi = async user => {
            try {
                const result = await favorites.syncFavorites(user);
                if (
                    user
                    && !result.stale
                    && !result.authenticated
                    && auth.getCurrentUser()?.id === user.id
                ) {
                    await auth.signOut();
                }
            } catch (error) {
                console.warn('[favorites] sync failed:', error);
            }
        };
        syncFollowsUi = async user => {
            if (topPickFollow) topPickFollow.disabled = true;
            try {
                const result = await follows.syncFollows(user);
                if (topPickFollow && !result.stale) topPickFollow.disabled = !result.authenticated;
                if (
                    user
                    && !result.stale
                    && !result.authenticated
                    && auth.getCurrentUser()?.id === user.id
                ) {
                    await auth.signOut();
                }
            } catch (error) {
                console.warn('[follows] sync failed:', error);
            }
        };
        syncVotingUi();
        await syncFavoritesUi(auth.getCurrentUser());
        await syncFollowsUi(auth.getCurrentUser());

        if (ENABLE_VOTING) {
            await initVoting().catch(err => console.warn('[voting] init failed:', err));
            syncVotingUi();
        }
    };

    if ('requestIdleCallback' in window) {
        window.requestIdleCallback(
            () => deferredBootstrap().catch(err => console.warn('[bootstrap] deferred init failed:', err)),
            { timeout: 1500 }
        );
    } else {
        setTimeout(() => {
            deferredBootstrap().catch(err => console.warn('[bootstrap] deferred init failed:', err));
        }, 0);
    }

});
