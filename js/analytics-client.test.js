import { describe, expect, test } from 'bun:test';
import { EVENTS } from '../src/lib/analytics-events.js';
import { createAnalytics, mirrorClientEvent } from './analytics-client.js';

function memoryStorage() {
    const values = new Map();
    return {
        getItem: key => values.get(key) ?? null,
        setItem: (key, value) => values.set(key, value),
    };
}

const eventTarget = { addEventListener() {} };

describe('analytics client', () => {
    test('mirrors top-pick alert impressions and clicks with allowlisted placement', () => {
        const calls = [];
        const capture = (...args) => calls.push(args);
        const fields = { trigger: 'top_pick_alert_cta', subject: 'cline' };
        mirrorClientEvent(EVENTS.TOP_PICK_ALERT_SHOWN, { ...fields, placement: 'answer' }, capture);
        mirrorClientEvent(EVENTS.TOP_PICK_ALERT_CLICKED, { ...fields, placement: 'row' }, capture);
        mirrorClientEvent(EVENTS.TOP_PICK_ALERT_CLICKED, { ...fields, placement: 'unknown' }, capture);
        expect(calls).toEqual([
            [EVENTS.TOP_PICK_ALERT_SHOWN, { ...fields, placement: 'answer' }],
            [EVENTS.TOP_PICK_ALERT_CLICKED, { ...fields, placement: 'row' }],
            [EVENTS.TOP_PICK_ALERT_CLICKED, fields],
        ]);
    });
    test('mirrors normalized switch destinations and actions with source path', () => {
        const calls = [];
        mirrorClientEvent(EVENTS.SWITCH_VOTE, { subject: 'cursor', target: 'cline', action: 'change', source_path: '/tools/cursor/alternatives', token_ms: 0, request_ms: 500.5, token_prefetched: false, secret: 'private' }, (...args) => calls.push(args));
        mirrorClientEvent(EVENTS.SWITCH_VOTE, { target: 'bad@email', action: 'delete' }, (...args) => calls.push(args));
        expect(calls).toEqual([
            ['switch_vote', { subject: 'cursor', target: 'cline', action: 'change', source_path: '/tools/cursor/alternatives', token_ms: 0, request_ms: 500.5, token_prefetched: false }],
            ['switch_vote', {}],
        ]);
    });
    test('mirrors only the allowlisted top-pick vote variant to PostHog', () => {
        const calls = [];
        const capture = (...args) => calls.push(args);
        mirrorClientEvent(EVENTS.SWITCH_VOTE, { variant: 'top_pick', action: 'set' }, capture);
        mirrorClientEvent(EVENTS.SWITCH_VOTE, { variant: 'other', action: 'set' }, capture);
        expect(calls).toEqual([
            [EVENTS.SWITCH_VOTE, { variant: 'top_pick', action: 'set' }],
            [EVENTS.SWITCH_VOTE, { action: 'set' }],
        ]);
    });
    test('mirrors only the prediction-vote and bets-share actions', () => {
        const calls = [];
        const capture = (...args) => calls.push(args);
        mirrorClientEvent(EVENTS.PREDICTION_VOTE, { trigger: 'calendar', subject: 'prediction-agentic-bills', action: 'change', private: 'drop' }, capture);
        mirrorClientEvent(EVENTS.PREDICTION_BETS_SHARE, { trigger: 'calendar', action: 'copy_link', private: 'drop' }, capture);
        mirrorClientEvent(EVENTS.PREDICTION_BETS_SHARE, { action: 'delete' }, capture);
        expect(calls).toEqual([
            [EVENTS.PREDICTION_VOTE, { trigger: 'calendar', subject: 'prediction-agentic-bills', action: 'change' }],
            [EVENTS.PREDICTION_BETS_SHARE, { trigger: 'calendar', action: 'copy_link' }],
            [EVENTS.PREDICTION_BETS_SHARE, {}],
        ]);
    });
    test('mirrors news source paths with normalized fields, not arbitrary properties', () => {
        const calls = [];
        const capture = (...args) => calls.push(args);
        mirrorClientEvent(EVENTS.NEWS_NEXT_STEP_CLICK, { trigger: 'tool_card', subject: 'claude-code', source_path: '/blog/today-in-ai-2026-11-23', email: 'private@example.com' }, capture);
        mirrorClientEvent(EVENTS.NEWS_NEXT_STEP_CLICK, { source_path: null }, capture);
        expect(calls).toEqual([
            [EVENTS.NEWS_NEXT_STEP_CLICK, { trigger: 'tool_card', subject: 'claude-code', source_path: '/blog/today-in-ai-2026-11-23' }],
            [EVENTS.NEWS_NEXT_STEP_CLICK, {}],
        ]);
    });

    test('mirrors blog tool clicks with the source post path', () => {
        const calls = [];
        mirrorClientEvent(EVENTS.BLOG_TOOL_CLICK, { trigger: 'tool_card', subject: 'cline', source_path: '/blog/cline-alternatives', extra: 'drop' }, (...args) => calls.push(args));
        expect(calls).toEqual([[EVENTS.BLOG_TOOL_CLICK, { trigger: 'tool_card', subject: 'cline', source_path: '/blog/cline-alternatives' }]]);
    });

    test('mirrors alternatives clicks with normalized fields and the source tool path', () => {
        const calls = [];
        const capture = (...args) => calls.push(args);
        const event = EVENTS.TOOL_ALTERNATIVES_CLICK;
        mirrorClientEvent(event, { trigger: 'top_pick', subject: 'claude-code', source_path: '/zh/tools/cursor', extra: 'drop' }, capture);
        mirrorClientEvent(event, { trigger: 'invalid', subject: 'bad@email', source_path: null }, capture);
        expect(calls).toEqual([
            [event, { trigger: 'top_pick', subject: 'claude-code', source_path: '/zh/tools/cursor' }],
            [event, {}],
        ]);
    });

    test('batches events and flushes at the size threshold', async () => {
        const calls = [];
        const client = createAnalytics({
            request: (...args) => { calls.push(args); return Promise.resolve(new Response(null, { status: 204 })); },
            storage: memoryStorage(),
            navigation: {},
            eventTarget,
            randomUUID: () => 'anonymous-id',
        });

        for (let index = 0; index < 10; index += 1) {
            client.track(EVENTS.OUTBOUND_CLICK, { subject: `tool-${index}` });
        }

        expect(calls).toHaveLength(1);
        const [, options] = calls[0];
        expect(options.keepalive).toBe(true);
        const payload = JSON.parse(options.body);
        expect(payload.events).toHaveLength(10);
        expect(payload.events[0].anonId).toBe('anonymous-id');
    });

    test('omits the anonymous id when privacy signals are enabled', () => {
        const calls = [];
        const client = createAnalytics({
            request: (...args) => { calls.push(args); return Promise.resolve(); },
            storage: memoryStorage(),
            navigation: { globalPrivacyControl: true },
            eventTarget,
            randomUUID: () => 'must-not-appear',
        });

        client.track(EVENTS.GATE_BLOCKED);
        client.flush();

        const payload = JSON.parse(calls[0][1].body);
        expect(payload.events[0].anonId).toBe('');
    });

    test('does not throw when the transport fails', () => {
        const client = createAnalytics({
            request: () => { throw new Error('offline'); },
            storage: memoryStorage(),
            navigation: {},
            eventTarget,
        });
        client.track(EVENTS.SIGNIN_STARTED);
        expect(() => client.flush()).not.toThrow();
    });

    test('calls the mirror with the event and fields regardless of privacy signals', () => {
        const calls = [];
        const client = createAnalytics({
            request: (...args) => { calls.push(args); return Promise.resolve(); },
            storage: memoryStorage(),
            navigation: { doNotTrack: '1' },
            eventTarget,
            mirror: (...args) => calls.push(args),
        });
        const fields = { trigger: 'tool_detail', subject: 'cursor' };

        client.track(EVENTS.OUTBOUND_CLICK, fields);
        client.flush();

        expect(calls[0]).toEqual([EVENTS.OUTBOUND_CLICK, fields]);
        expect(JSON.parse(calls[1][1].body).events[0].anonId).toBe('');
    });

    test('keeps the events queue working when the mirror throws', () => {
        const calls = [];
        const client = createAnalytics({
            request: (...args) => { calls.push(args); return Promise.resolve(); },
            storage: memoryStorage(),
            navigation: {},
            eventTarget,
            mirror() { throw new Error('mirror unavailable'); },
        });

        expect(() => client.track(EVENTS.OUTBOUND_CLICK, { subject: 'cursor' })).not.toThrow();
        expect(() => client.flush()).not.toThrow();
        expect(JSON.parse(calls[0][1].body).events).toHaveLength(1);
    });

    test('mirrors only client catalog events with normalized, allowlisted fields', () => {
        const calls = [];
        mirrorClientEvent(EVENTS.OUTBOUND_CLICK, {
            trigger: 'tool_detail',
            subject: 'cursor',
            provider: 'github',
            value: 2,
            durationMs: 25,
            email: 'private@example.com',
            anonId: 'private-id',
            unknown: 'not forwarded',
        }, (...args) => calls.push(args));
        mirrorClientEvent(EVENTS.SIGNIN_COMPLETED, { trigger: 'sidebar', email: 'private@example.com' }, (...args) => calls.push(args));

        expect(calls).toEqual([[
            EVENTS.OUTBOUND_CLICK,
            { trigger: 'tool_detail', subject: 'cursor', provider: 'github', value: 2, durationMs: 25 },
        ]]);
    });
});
