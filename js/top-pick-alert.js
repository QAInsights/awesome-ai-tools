import { EVENTS } from '../src/lib/analytics-events.js';
import { analytics } from './analytics-client.js';
import { auth } from './auth.js';
import { authAttribution, signInModalReady } from './auth-attribution.js';

const TRIGGER = 'top_pick_alert';
const KEY = 'aat_top_pick_alert';
const MAX_AGE = 10 * 60 * 1000;

export function initializeTopPickAlert(root, source, {
    authManager = auth, attribution = authAttribution, track = analytics.track,
    storage = globalThis.sessionStorage, now = Date.now, modalReady = signInModalReady,
} = {}) {
    const signIn = root.querySelector('[data-top-pick-signin]');
    const follow = root.querySelector('[data-top-pick-follow]');
    const { toolSlug: target, toolName } = signIn.dataset;
    let guestSaved = false;
    let voteCurrent = false;
    let authReady = false;
    let signedIn = false;
    let impressed = false;
    let intentUntil = 0;

    function readIntent() {
        try {
            const intent = JSON.parse(storage?.getItem(KEY) ?? 'null');
            return intent?.source === source && intent.target === target && intent.until > now();
        } catch {
            return false;
        }
    }

    function render() {
        signIn.hidden = !authReady || signedIn || !voteCurrent || !(guestSaved || readIntent());
        root.hidden = signIn.hidden && follow.hidden;
        if (!signIn.hidden && !impressed) {
            impressed = true;
            track(EVENTS.TOP_PICK_ALERT_SHOWN, { trigger: TRIGGER, subject: target });
        }
    }

    function syncAuth() {
        signedIn = authManager.isAuthenticated();
        if (signedIn) {
            guestSaved = false;
            if (intentUntil > now() || readIntent()) {
                follow.hidden = false;
                intentUntil = 0;
                try { storage?.removeItem(KEY); } catch {}
            }
        } else {
            follow.hidden = true;
        }
        render();
    }

    signIn.addEventListener('click', async () => {
        await modalReady;
        if (signIn.hidden || authManager.isAuthenticated()) return;
        intentUntil = now() + MAX_AGE;
        try { storage?.setItem(KEY, JSON.stringify({ source, target, until: intentUntil })); } catch {}
        attribution.open(TRIGGER, toolName);
    });
    authManager.onAuthChange(syncAuth);
    const ready = modalReady.then(() => {
        authReady = true;
        syncAuth();
    });
    return {
        setVoteCurrent(current) {
            voteCurrent = current;
            render();
        },
        async voteSaved() {
            await ready;
            if (authManager.isAuthenticated() || !voteCurrent) return;
            guestSaved = true;
            render();
        },
    };
}
