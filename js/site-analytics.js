import {
    BLOG_TOOL_TRIGGERS,
    CALENDAR_DOWNLOAD_TRIGGERS,
    CALENDAR_SEARCH_TRIGGERS,
    CALENDAR_VIEW_TRIGGERS,
    EVENTS,
    NEWS_NEXT_STEP_TRIGGERS,
    REF_SOURCES,
    TOOL_ALTERNATIVES_TRIGGERS,
} from '../src/lib/analytics-events.js';
import { analytics } from './analytics-client.js';
import { authAttribution } from './auth-attribution.js';
import { initializeDirectoryShare } from './directory-share.js';
import { capture, initPostHog } from './posthog.js';

export function shareVisitProperties(pathname, search) {
    const params = new URLSearchParams(search);
    const ref = params.get('ref');
    if (!['tool_share', 'category_share', 'switch_share'].includes(ref)) return null;
    return { share_ref: ref, share_medium: params.get('utm_medium')?.slice(0, 64) || 'copy_link', $pathname: pathname, source_path: pathname };
}

export function recordShareVisit(pathname, search, { storage, captureEvent = capture } = {}) {
    const properties = shareVisitProperties(pathname, search);
    if (!properties) return false;
    try {
        storage ??= globalThis.window?.sessionStorage;
        if (!storage) return false;
        const key = `aat_share_visit:${pathname.replace(/\/$/, '') || '/'}`;
        if (storage.getItem(key)) return false;
        storage.setItem(key, '1');
        captureEvent('share_visit', properties);
        return true;
    } catch { return false; }
}

export function outboundProperties(anchor, location) {
    let url;
    try { url = new URL(anchor.href); } catch { return null; }
    if (!['http:', 'https:'].includes(url.protocol) || url.hostname === location.hostname) return null;
    const row = anchor.closest('[data-compare-row]');
    const tool = row?.dataset.slug || location.pathname.match(/^\/(?:zh\/)?tools\/([^/]+)\/?$/)?.[1] || '';
    if (!tool) return null;
    return { tool, url: url.href, destination_host: url.hostname, source_path: location.pathname, $pathname: location.pathname };
}

// Pure decision: an incoming `?ref=badge` link means a maker added the
// Featured badge to their README - count which tool it refers to.
export function badgeReferralEvent(pathname, search) {
    if (new URLSearchParams(search).get('ref') !== 'badge') return null;
    const match = pathname.match(/^\/(?:zh\/)?tools\/([^/]+)\/?$/);
    const subject = match ? decodeURIComponent(match[1]) : '';
    return { trigger: subject ? 'tool_page' : 'home', subject };
}

const VISIT_KEY = 'aat_visit';

function bareHost(hostname) {
    return hostname.toLowerCase().replace(/^www\./, '');
}

// Pure decision: where a new session came from. Same-site referrers count as direct.
export function visitEvent(referrer, search, ownHostname) {
    let subject = '';
    try {
        subject = referrer ? bareHost(new URL(referrer).hostname) : '';
    } catch {}
    if (subject === bareHost(ownHostname)) subject = '';
    const ref = (new URLSearchParams(search).get('ref') ?? '').trim().toLowerCase();
    const trigger = !ref ? '' : REF_SOURCES.includes(ref) ? ref : 'other';
    return { trigger, subject };
}

function isNewSession() {
    try {
        if (window.sessionStorage.getItem(VISIT_KEY)) return false;
        window.sessionStorage.setItem(VISIT_KEY, '1');
        return true;
    } catch {
        return false;
    }
}

if (typeof window !== 'undefined') {
    initPostHog();
    initializeDirectoryShare();
    recordShareVisit(window.location.pathname, window.location.search);

    if (isNewSession()) {
        analytics.track(EVENTS.VISIT, visitEvent(document.referrer, window.location.search, window.location.hostname));
    }

    const referral = badgeReferralEvent(window.location.pathname, window.location.search);
    if (referral) {
        analytics.track(EVENTS.BADGE_REFERRAL, referral);
        // Strip ref so reloads/shares don't double-count the referral.
        const url = new URL(window.location.href);
        url.searchParams.delete('ref');
        window.history.replaceState(null, '', url);
    }
}

function placement(anchor) {
    if (anchor.closest('[data-compare-row]')) return 'tool_card';
    const bare = window.location.pathname.replace(/^\/zh(?=\/|$)/, '') || '/';
    if (bare.startsWith('/compare')) return 'comparison';
    if (bare.startsWith('/category')) return 'category';
    if (bare.startsWith('/tools/')) return 'tool_detail';
    return 'unknown';
}

function trackNewsNextStep(event) {
    const nextStep = event.target.closest?.('[data-news-next-step]');
    if (nextStep && NEWS_NEXT_STEP_TRIGGERS.includes(nextStep.dataset.newsNextStep)) {
        analytics.track(EVENTS.NEWS_NEXT_STEP_CLICK, {
            trigger: nextStep.dataset.newsNextStep,
            subject: nextStep.dataset.newsSubject,
            source_path: window.location.pathname,
        });
    }
}

function trackBlogToolClick(event) {
    const link = event.target.closest?.('a[data-blog-tool]');
    const trigger = link?.dataset.blogTool;
    if (BLOG_TOOL_TRIGGERS.includes(trigger)) {
        analytics.track(EVENTS.BLOG_TOOL_CLICK, {
            trigger,
            subject: link.dataset.blogSubject,
            source_path: window.location.pathname,
        });
    }
}

function trackToolAlternativesClick(event) {
    const link = event.target.closest?.('a[data-tool-alternatives-click]');
    const trigger = link?.dataset.toolAlternativesClick;
    if (TOOL_ALTERNATIVES_TRIGGERS.includes(trigger)) {
        analytics.track(EVENTS.TOOL_ALTERNATIVES_CLICK, {
            trigger,
            subject: link.dataset.toolAlternativesSubject,
            source_path: window.location.pathname,
        });
    }
}

function trackCalendarInteraction(event) {
    const target = event.target.closest?.('[data-cal-download], [data-cal-view]');
    if (!target) return;
    if (target.dataset.calDownload !== undefined) {
        const trigger = target.dataset.calDownload;
        if (CALENDAR_DOWNLOAD_TRIGGERS.includes(trigger)) {
            analytics.track(EVENTS.CALENDAR_DOWNLOAD, { trigger, subject: target.dataset.calSubject });
        }
        return;
    }
    const trigger = target.dataset.calView;
    if (CALENDAR_VIEW_TRIGGERS.includes(trigger)) {
        analytics.track(EVENTS.CALENDAR_VIEW, { trigger, subject: target.dataset.calSubject });
    }
}

export function trackAdvertiseBooking(event, captureEvent = capture) {
    const placement = event.target.closest?.('a[data-advertise-book]')?.dataset.advertiseBook;
    if (placement === 'hero' || placement === 'footer') {
        captureEvent('advertise_book_click', { placement });
    }
}

document.addEventListener('auxclick', event => {
    if (event.button === 1) {
        trackNewsNextStep(event);
        trackBlogToolClick(event);
        trackToolAlternativesClick(event);
        trackCalendarInteraction(event);
        trackAdvertiseBooking(event);
    }
}, { capture: true });

document.addEventListener('click', event => {
    if ((event.button ?? 0) === 0) {
        trackNewsNextStep(event);
        trackBlogToolClick(event);
        trackToolAlternativesClick(event);
        trackCalendarInteraction(event);
        trackAdvertiseBooking(event);
    }

    const authTrigger = event.target.closest?.('[data-auth-trigger]');
    if (authTrigger && authTrigger.dataset.newsSubscribe === undefined) {
        event.preventDefault();
        authAttribution.open(authTrigger.dataset.authTrigger);
        return;
    }

    const anchor = event.target.closest?.('a[href^="http"]');
    if (!anchor) return;

    const properties = outboundProperties(anchor, window.location);
    if (!properties) return;
    analytics.track(EVENTS.OUTBOUND_CLICK, {
        trigger: placement(anchor),
        subject: properties.tool,
        ...properties,
    });
}, { capture: true });

document.addEventListener('calendar:search', event => {
    const trigger = event.detail?.outcome;
    if (CALENDAR_SEARCH_TRIGGERS.includes(trigger)) {
        analytics.track(EVENTS.CALENDAR_SEARCH, { trigger });
    }
});
