import { EVENTS, TOP_PICK_ALERT_TRIGGER } from '../src/lib/analytics-events.js';
import { analytics } from './analytics-client.js';
import { auth } from './auth.js';
import { authAttribution, signInModalReady } from './auth-attribution.js';

const KEY = 'aat_top_pick_alert';
const MAX_AGE = 10 * 60 * 1000;

export function initializeTopPickAlert(root, {
    authManager = auth, attribution = authAttribution, track = analytics.track,
    storage = globalThis.sessionStorage, now = Date.now, modalReady = signInModalReady,
    source = globalThis.location?.pathname, Observer = globalThis.IntersectionObserver,
} = {}) {
    const signIn = root.querySelector('[data-top-pick-signin]');
    const follow = root.querySelector('[data-top-pick-follow]');
    const followButton = follow.querySelector('button');
    const { toolSlug: target, toolName } = signIn.dataset;
    const fields = { trigger: TOP_PICK_ALERT_TRIGGER, subject: target, placement: root.dataset.topPickAlert };
    const defaultLabel = followButton.dataset.followDefault;
    let intent;

    function readIntent() {
        try {
            const saved = intent ?? JSON.parse(storage?.getItem(KEY) ?? 'null');
            return saved?.source === source && saved.target === target && saved.until > now();
        } catch {
            return false;
        }
    }

    function syncAuth() {
        const signedIn = authManager.isAuthenticated();
        signIn.hidden = signedIn;
        follow.hidden = !signedIn;
        if (signedIn && readIntent()) {
            const label = `Follow ${toolName}`;
            followButton.dataset.followDefault = label;
            if (followButton.getAttribute('aria-pressed') !== 'true') {
                followButton.querySelector('[data-follow-label]').textContent = label;
            }
            intent = undefined;
            try { storage?.removeItem(KEY); } catch {}
        } else if (!signedIn) {
            followButton.dataset.followDefault = defaultLabel;
        }
    }

    signIn.addEventListener('click', async () => {
        track(EVENTS.TOP_PICK_ALERT_CLICKED, fields);
        await modalReady;
        if (authManager.isAuthenticated()) return;
        intent = { source, target, until: now() + MAX_AGE };
        try { storage?.setItem(KEY, JSON.stringify(intent)); } catch {}
        attribution.open(TOP_PICK_ALERT_TRIGGER, toolName);
    });
    followButton.addEventListener('click', () => track(EVENTS.TOP_PICK_ALERT_CLICKED, fields));
    authManager.onAuthChange(syncAuth);
    syncAuth();

    if (Observer) {
        let shown = false;
        const observer = new Observer(entries => {
            if (shown || !entries.some(entry => entry.isIntersecting)) return;
            shown = true;
            observer.disconnect();
            track(EVENTS.TOP_PICK_ALERT_SHOWN, fields);
        });
        observer.observe(root);
    }
}
