import { EVENTS, TOP_PICK_ALERT_TRIGGER } from '../src/lib/analytics-events.js';
import { analytics } from './analytics-client.js';
import { auth } from './auth.js';
import { authAttribution, signInModalReady } from './auth-attribution.js';

const KEY = 'aat_post_vote_top_pick_alert';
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
    let voteCurrent = false;
    let guestSaved = false;
    let intent;

    function readIntent() {
        try {
            const saved = intent ?? JSON.parse(storage?.getItem(KEY) ?? 'null');
            return saved?.source === source && saved.target === target && saved.until > now();
        } catch {
            return false;
        }
    }

    function render() {
        signIn.hidden = authManager.isAuthenticated() || !voteCurrent || !(guestSaved || readIntent());
        root.hidden = signIn.hidden && follow.hidden;
    }

    function syncAuth() {
        const signedIn = authManager.isAuthenticated();
        if (!signedIn) {
            follow.hidden = true;
        } else {
            guestSaved = false;
        }
        if (signedIn && readIntent()) {
            follow.hidden = false;
            intent = undefined;
            try { storage?.removeItem(KEY); } catch {}
        }
        render();
    }

    signIn.addEventListener('click', async () => {
        await modalReady;
        if (signIn.hidden || authManager.isAuthenticated()) return;
        track(EVENTS.TOP_PICK_ALERT_CLICKED, fields);
        intent = { source, target, until: now() + MAX_AGE };
        try { storage?.setItem(KEY, JSON.stringify(intent)); } catch {}
        attribution.open(TOP_PICK_ALERT_TRIGGER, toolName);
    });
    followButton.addEventListener('click', () => {
        if (!follow.hidden) track(EVENTS.TOP_PICK_ALERT_CLICKED, fields);
    });
    authManager.onAuthChange(syncAuth);
    syncAuth();

    if (Observer) {
        let shown = false;
        const observer = new Observer(entries => {
            if (shown || root.hidden || !entries.some(entry => entry.isIntersecting)) return;
            shown = true;
            observer.disconnect();
            track(EVENTS.TOP_PICK_ALERT_SHOWN, fields);
        });
        observer.observe(root);
    }
    return {
        setVoteCurrent(current) {
            voteCurrent = current;
            render();
        },
        voteSaved() {
            if (!voteCurrent || authManager.isAuthenticated()) return;
            guestSaved = true;
            render();
        },
    };
}
