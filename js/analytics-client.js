import { EVENT_CATALOG, normalizeEventFields } from '../src/lib/analytics-events.js';
import { capture } from './posthog.js';

const STORAGE_KEY = 'aat_aid';
const FLUSH_SIZE = 10;
const FLUSH_DELAY_MS = 2_000;
const MIRRORED_FIELDS = ['trigger', 'subject', 'provider', 'value', 'durationMs', 'placement'];

export function mirrorClientEvent(event, fields, captureEvent = capture) {
    if (!EVENT_CATALOG[event]?.client) return;
    const normalized = normalizeEventFields(event, fields);
    if (!normalized) return;
    const props = {};
    for (const field of MIRRORED_FIELDS) {
        const value = normalized[field];
        if (value !== '' && value !== undefined) props[field] = value;
    }
    if (event === 'outbound_click') {
        for (const field of ['tool', 'url', 'destination_host', 'source_path', '$pathname']) {
            if (typeof fields[field] === 'string') props[field] = fields[field];
        }
    }
    if (event === 'switch_vote') {
        if (normalized.target) props.target = normalized.target;
        if (normalized.action) props.action = normalized.action;
        if (normalized.variant === 'top_pick') props.variant = normalized.variant;
        for (const key of ['token_ms', 'request_ms', 'token_prefetched']) if (normalized[key] !== undefined) props[key] = normalized[key];
        if (typeof fields.source_path === 'string') props.source_path = fields.source_path;
    }
    if (event === 'prediction_vote' || event === 'prediction_bets_share') {
        if (normalized.action) props.action = normalized.action;
    }
    if (['news_next_step_click', 'tool_alternatives_click', 'blog_tool_click'].includes(event) && typeof fields.source_path === 'string') props.source_path = fields.source_path;
    captureEvent(event, props);
}

export function createAnalytics({
    request = globalThis.fetch,
    storage = globalThis.localStorage,
    navigation = globalThis.navigator,
    eventTarget = globalThis.window,
    randomUUID = () => globalThis.crypto?.randomUUID?.() ?? '',
    mirror = null,
} = {}) {
    let queue = [];
    let timer = null;
    let initialized = false;

    function anonymousId() {
        if (navigation?.globalPrivacyControl || navigation?.doNotTrack === '1') return '';
        try {
            let id = storage?.getItem(STORAGE_KEY) ?? '';
            if (!id) {
                id = randomUUID();
                if (id) storage?.setItem(STORAGE_KEY, id);
            }
            return id;
        } catch {
            return '';
        }
    }

    function schedule() {
        if (timer !== null) return;
        timer = setTimeout(() => {
            timer = null;
            flush();
        }, FLUSH_DELAY_MS);
    }

    function flush() {
        if (timer !== null) {
            clearTimeout(timer);
            timer = null;
        }
        if (queue.length === 0) return;
        const events = queue;
        queue = [];
        try {
            Promise.resolve(request('/api/events', {
                method: 'POST',
                headers: {
                    'Accept': 'application/json',
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ events }),
                keepalive: true,
            })).catch(() => {});
        } catch {}
    }

    function track(event, fields = {}) {
        try {
            mirror?.(event, fields);
        } catch {}
        try {
            queue.push({ ...fields, event, anonId: anonymousId() });
            if (queue.length >= FLUSH_SIZE) flush();
            else schedule();
        } catch {}
    }

    function initialize() {
        if (initialized) return;
        initialized = true;
        eventTarget?.addEventListener?.('pagehide', flush);
    }

    initialize();
    return { flush, track };
}

export const analytics = createAnalytics({ mirror: mirrorClientEvent });
