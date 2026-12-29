import { describe, expect, mock, test } from 'bun:test';
import { analytics } from './analytics-client.js';

// Module top-level touches window/document; stub them before importing.
let handleClick;
let handleAuxClick;
let handleCalendarSearch;
const clickSignIn = mock(() => {});
globalThis.window = { location: { pathname: '/', search: '', hostname: 'ai.dosa.dev', href: 'https://ai.dosa.dev/' } };
globalThis.document = {
    addEventListener(type, listener) {
        if (type === 'click') handleClick = listener;
        if (type === 'auxclick') handleAuxClick = listener;
        if (type === 'calendar:search') handleCalendarSearch = listener;
    },
    getElementById(id) {
        if (id === 'signInTriggerBtn') return { click: clickSignIn };
        if (id === 'signInModal') return {};
        return null;
    },
    querySelectorAll: () => [],
    referrer: '',
};

const { badgeReferralEvent, visitEvent, outboundProperties, shareVisitProperties, recordShareVisit, trackAdvertiseBooking } = await import('./site-analytics.js');

test('captures only valid advertise booking placements', () => {
    const capture = mock(() => {});
    for (const placement of ['hero', 'footer', 'unknown', '']) {
        const link = { dataset: { advertiseBook: placement } };
        trackAdvertiseBooking({ target: { closest: selector => selector === 'a[data-advertise-book]' ? link : null } }, capture);
    }
    trackAdvertiseBooking({ target: { closest: () => null } }, capture);
    expect(capture.mock.calls).toEqual([
        ['advertise_book_click', { placement: 'hero' }],
        ['advertise_book_click', { placement: 'footer' }],
    ]);
});

test('leaves the booking link usable with no PostHog SDK initialized', () => {
    const link = { dataset: { advertiseBook: 'hero' } };
    const target = { closest: selector => selector === 'a[data-advertise-book]' ? link : null };
    const preventDefault = mock(() => {});
    expect(() => handleClick({ target, button: 0, preventDefault })).not.toThrow();
    expect(() => handleAuxClick({ target, button: 1, preventDefault })).not.toThrow();
    expect(preventDefault).not.toHaveBeenCalled();
});

test('clicks track each news next step with its subject and source path without blocking navigation', () => {
    const track = analytics.track;
    const calls = [];
    analytics.track = (...args) => calls.push(args);
    const preventDefault = mock(() => {});
    try {
        for (const trigger of ['tool_card', 'tool_alternatives', 'next_brief', 'prev_brief', 'invalid']) {
            const step = { dataset: { newsNextStep: trigger, newsSubject: 'claude-code' } };
            handleClick({ target: { closest: selector => selector === '[data-news-next-step]' ? step : null }, preventDefault });
        }
        expect(calls).toEqual(['tool_card', 'tool_alternatives', 'next_brief', 'prev_brief'].map(trigger => [
            'news_next_step_click', { trigger, subject: 'claude-code', source_path: '/' },
        ]));
        expect(preventDefault).not.toHaveBeenCalled();
    } finally {
        analytics.track = track;
    }
});

test('tracks top alternatives for primary and middle clicks without blocking navigation', () => {
    const track = analytics.track;
    const calls = [];
    analytics.track = (...args) => calls.push(args);
    const preventDefault = mock(() => {});
    const destinations = [
        ['top_pick', 'claude-code'],
        ['top_compare', 'cursor-vs-claude-code'],
        ['top_all', 'cursor'],
    ];
    try {
        for (const [trigger, subject] of [...destinations, ['invalid', 'cursor']]) {
            const link = { dataset: { toolAlternativesClick: trigger, toolAlternativesSubject: subject } };
            const target = { closest: selector => selector === 'a[data-tool-alternatives-click]' ? link : null };
            handleClick({ target, button: 0, preventDefault });
            handleClick({ target, button: 1, preventDefault });
            handleAuxClick({ target, button: 1, preventDefault });
            handleAuxClick({ target, button: 2, preventDefault });
        }
        handleClick({ target: { closest: () => null }, button: 0, preventDefault });
        expect(calls).toEqual(destinations.flatMap(([trigger, subject]) => {
            const call = ['tool_alternatives_click', { trigger, subject, source_path: '/' }];
            return [call, call];
        }));
        expect(preventDefault).not.toHaveBeenCalled();
    } finally {
        analytics.track = track;
    }
});

test('subscription auth buttons defer to news-subscribe to preserve pending subscription intent', () => {
    const cta = { dataset: { authTrigger: 'news_cta', newsSubscribe: '' } };
    const before = clickSignIn.mock.calls.length;
    const preventDefault = mock(() => {});
    handleClick({ target: { closest: selector => selector === '[data-auth-trigger]' ? cta : null }, preventDefault });
    expect(clickSignIn.mock.calls.length).toBe(before);
    expect(preventDefault).not.toHaveBeenCalled();
});

test('counts middle-click next steps once and ignores right clicks and unrelated auxclicks', () => {
    const track = analytics.track;
    const calls = [];
    analytics.track = (...args) => calls.push(args);
    const preventDefault = mock(() => {});
    const step = { dataset: { newsNextStep: 'tool_card', newsSubject: 'claude-code' } };
    const target = { closest: selector => selector === '[data-news-next-step]' ? step : null };
    try {
        handleClick({ target, button: 1, preventDefault });
        handleAuxClick({ target, button: 1, preventDefault });
        expect(calls).toEqual([['news_next_step_click', { trigger: 'tool_card', subject: 'claude-code', source_path: '/' }]]);
        handleClick({ target, button: 2, preventDefault });
        handleAuxClick({ target, button: 2, preventDefault });
        handleAuxClick({ target, button: 0, preventDefault });
        handleAuxClick({ target: { closest: () => null }, button: 1, preventDefault });
        expect(calls).toHaveLength(1);
        handleClick({ target, button: 0, preventDefault });
        handleAuxClick({ target, button: 0, preventDefault });
        expect(calls).toHaveLength(2);
        expect(preventDefault).not.toHaveBeenCalled();
    } finally {
        analytics.track = track;
    }
});

test('tracks blog tool box links for primary and middle clicks without blocking navigation', () => {
    const track = analytics.track;
    const calls = [];
    analytics.track = (...args) => calls.push(args);
    const preventDefault = mock(() => {});
    const link = { dataset: { blogTool: 'tool_card', blogSubject: 'cline' } };
    const target = { closest: selector => selector === 'a[data-blog-tool]' ? link : null };
    try {
        handleClick({ target, button: 0, preventDefault });
        handleAuxClick({ target, button: 1, preventDefault });
        handleAuxClick({ target, button: 2, preventDefault });
        const call = ['blog_tool_click', { trigger: 'tool_card', subject: 'cline', source_path: '/' }];
        expect(calls).toEqual([call, call]);
        expect(preventDefault).not.toHaveBeenCalled();
    } finally {
        analytics.track = track;
    }
});

test('delegates calendar downloads and views for left and middle clicks', () => {
    const track = analytics.track;
    const calls = [];
    analytics.track = (...args) => calls.push(args);
    const download = { dataset: { calDownload: 'csv', calSubject: 'year' } };
    const subscribe = { dataset: { calDownload: 'subscribe_events_apple', calSubject: 'year' } };
    const embedCopy = { dataset: { calDownload: 'embed_copy_html', calSubject: 'world-robot-conference' } };
    const view = { dataset: { calView: 'month', calSubject: 'june' } };
    const unknown = { dataset: { calDownload: 'unknown', calSubject: 'year' } };
    const targetFor = item => ({ closest: selector => selector === '[data-cal-download], [data-cal-view]' ? item : null });
    try {
        handleClick({ target: targetFor(download), button: 0 });
        handleClick({ target: targetFor(subscribe), button: 0 });
        handleClick({ target: targetFor(embedCopy), button: 0 });
        handleClick({ target: targetFor(unknown), button: 0 });
        handleClick({ target: targetFor(view), button: 1 });
        handleAuxClick({ target: targetFor(view), button: 1 });
        expect(calls).toEqual([
            ['calendar_download', { trigger: 'csv', subject: 'year' }],
            ['calendar_download', { trigger: 'subscribe_events_apple', subject: 'year' }],
            ['calendar_download', { trigger: 'embed_copy_html', subject: 'world-robot-conference' }],
            ['calendar_view', { trigger: 'month', subject: 'june' }],
        ]);
    } finally {
        analytics.track = track;
    }
});

test('tracks only the search outcome and never forwards search text', () => {
    const track = analytics.track;
    const calls = [];
    analytics.track = (...args) => calls.push(args);
    try {
        handleCalendarSearch({ detail: { outcome: 'no_results', query: 'private query text' } });
        handleCalendarSearch({ detail: { outcome: 'unknown', query: 'private query text' } });
        expect(calls).toEqual([['calendar_search', { trigger: 'no_results' }]]);
    } finally {
        analytics.track = track;
    }
});

test('records each shared page only once per browser session', () => {
    const values = new Map();
    const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
    const captureEvent = mock(() => {});
    const options = { storage, captureEvent };
    expect(recordShareVisit('/tools/cursor', '?ref=tool_share', options)).toBe(true);
    expect(recordShareVisit('/tools/cursor/', '?ref=tool_share&utm_medium=chat', options)).toBe(false);
    expect(recordShareVisit('/tools/claude', '?ref=tool_share', options)).toBe(true);
    expect(recordShareVisit('/tools/other', '', options)).toBe(false);
    expect(captureEvent).toHaveBeenCalledTimes(2);
    values.clear();
    expect(recordShareVisit('/tools/cursor', '?ref=tool_share', options)).toBe(true);
});

test('does not throw or repeatedly capture when session storage is blocked', () => {
    const captureEvent = mock(() => {});
    expect(recordShareVisit('/tools/cursor', '?ref=tool_share', {
        storage: { getItem() { throw new Error('blocked'); } }, captureEvent,
    })).toBe(false);
    expect(captureEvent).not.toHaveBeenCalled();
});

test('outbound captures tool, destination and source on cards and tool pages', () => {
    const anchor = { href: 'https://cursor.com/download', closest: () => ({ dataset: { slug: 'cursor' } }) };
    expect(outboundProperties(anchor, window.location)).toEqual({ tool: 'cursor', url: anchor.href, destination_host: 'cursor.com', source_path: '/', $pathname: '/' });
    expect(outboundProperties({ ...anchor, closest: () => null }, { ...window.location, pathname: '/tools/cursor' }).tool).toBe('cursor');
    expect(outboundProperties({ ...anchor, href: 'invalid' }, window.location)).toBeNull();
    expect(outboundProperties({ ...anchor, closest: () => null }, window.location)).toBeNull();
    expect(outboundProperties({ ...anchor, href: 'https://ai.dosa.dev/tools/cursor' }, window.location)).toBeNull();
});

test('share visits record shipped refs even mid-session, with medium and page', () => {
    expect(shareVisitProperties('/tools/cursor/alternatives', '?ref=switch_share').share_ref).toBe('switch_share');
    expect(shareVisitProperties('/tools/cursor', '?ref=tool_share')).toEqual({ share_ref: 'tool_share', share_medium: 'copy_link', source_path: '/tools/cursor', $pathname: '/tools/cursor' });
    expect(shareVisitProperties('/category/ides', '?ref=category_share&utm_medium=chat').share_medium).toBe('chat');
    expect(shareVisitProperties('/', '')).toBeNull();
    expect(shareVisitProperties('/', '?ref=invalid')).toBeNull();
});

test('a workflow guide button opens the existing sign-in modal', () => {
    const cta = { dataset: { authTrigger: 'workflow_guide' } };
    const preventDefault = mock(() => {});
    handleClick({
        target: { closest: selector => selector === '[data-auth-trigger]' ? cta : null },
        preventDefault,
    });

    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(clickSignIn).toHaveBeenCalledTimes(1);
});

describe('badgeReferralEvent', () => {
    test('returns a tool_page event for a tool URL with ref=badge', () => {
        expect(badgeReferralEvent('/tools/cursor', '?ref=badge')).toEqual({ trigger: 'tool_page', subject: 'cursor' });
        expect(badgeReferralEvent('/tools/claude-code/', '?ref=badge&utm=x')).toEqual({ trigger: 'tool_page', subject: 'claude-code' });
    });

    test('returns a home event with empty subject outside tool pages', () => {
        expect(badgeReferralEvent('/', '?ref=badge')).toEqual({ trigger: 'home', subject: '' });
        expect(badgeReferralEvent('/category/ai-ides', '?ref=badge')).toEqual({ trigger: 'home', subject: '' });
    });

    test('returns null without ref=badge', () => {
        expect(badgeReferralEvent('/tools/cursor', '')).toBeNull();
        expect(badgeReferralEvent('/tools/cursor', '?ref=x')).toBeNull();
        expect(badgeReferralEvent('/', '?tool=cursor')).toBeNull();
    });
});

describe('visitEvent', () => {
    test('records the external referrer host without www', () => {
        expect(visitEvent('https://www.google.com/', '', 'ai.dosa.dev')).toEqual({ trigger: '', subject: 'google.com' });
        expect(visitEvent('https://github.com/QAInsights/awesome-ai-tools', '', 'ai.dosa.dev')).toEqual({ trigger: '', subject: 'github.com' });
    });

    test('treats missing, invalid, and same-site referrers as direct', () => {
        expect(visitEvent('', '', 'ai.dosa.dev').subject).toBe('');
        expect(visitEvent('not a url', '', 'ai.dosa.dev').subject).toBe('');
        expect(visitEvent('https://ai.dosa.dev/tools/cursor', '', 'ai.dosa.dev').subject).toBe('');
    });

    test('maps ?ref= to a known source or other', () => {
        expect(visitEvent('', '?ref=badge', 'ai.dosa.dev').trigger).toBe('badge');
        expect(visitEvent('', '?ref=Newsletter', 'ai.dosa.dev').trigger).toBe('newsletter');
        expect(visitEvent('', '?ref=tool_share', 'ai.dosa.dev').trigger).toBe('tool_share');
        expect(visitEvent('', '?ref=category_share', 'ai.dosa.dev').trigger).toBe('category_share');
        expect(visitEvent('', '?ref=producthunt', 'ai.dosa.dev').trigger).toBe('other');
        expect(visitEvent('', '?utm_source=x', 'ai.dosa.dev').trigger).toBe('');
    });
});
