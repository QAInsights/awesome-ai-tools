import { describe, expect, test } from 'bun:test';
import {
    CALENDAR_DOWNLOAD_TRIGGERS,
    CALENDAR_SEARCH_TRIGGERS,
    CALENDAR_VIEW_TRIGGERS,
    EVENTS,
    normalizeClientEvent,
    sanitizeAuthTrigger,
} from './analytics-events.js';

describe('analytics event catalog', () => {
    test('attributes the post-vote alert impression and existing sign-in funnel', () => {
        const trigger = 'top_pick_alert';
        expect(sanitizeAuthTrigger(trigger)).toBe(trigger);
        expect(normalizeClientEvent({ event: EVENTS.TOP_PICK_ALERT_SHOWN, trigger, subject: 'cline' })).toMatchObject({ trigger, subject: 'cline' });
        for (const event of [EVENTS.SIGNIN_MODAL_SHOWN, EVENTS.SIGNIN_STARTED]) {
            expect(normalizeClientEvent({ event, trigger })).toMatchObject({ trigger });
        }
    });
    test('accepts calendar telemetry triggers and rejects unknown values', () => {
        expect(CALENDAR_DOWNLOAD_TRIGGERS).toEqual(expect.arrayContaining([
            'subscribe_events_apple',
            'subscribe_events_google',
            'subscribe_events_outlook',
            'subscribe_events_copy',
            'subscribe_history_apple',
            'subscribe_history_google',
            'subscribe_history_outlook',
            'subscribe_history_copy',
            'embed_copy_html',
            'embed_copy_markdown',
        ]));
        const definitions = [
            [EVENTS.CALENDAR_DOWNLOAD, CALENDAR_DOWNLOAD_TRIGGERS, 'june'],
            [EVENTS.CALENDAR_VIEW, CALENDAR_VIEW_TRIGGERS, 'year'],
            [EVENTS.CALENDAR_SEARCH, CALENDAR_SEARCH_TRIGGERS, ''],
        ];
        for (const [event, triggers, subject] of definitions) {
            expect(Object.isFrozen(triggers)).toBe(true);
            for (const trigger of triggers) {
                expect(normalizeClientEvent({ event, trigger, subject })).toMatchObject({ event, trigger, subject });
            }
            expect(normalizeClientEvent({ event, trigger: 'unknown', subject })).toMatchObject({ trigger: '', subject });
        }
    });

    test('normalizes switch timing and prefetch fields without coercing invalid values', () => {
        expect(normalizeClientEvent({ event: EVENTS.SWITCH_VOTE, token_ms: 0, request_ms: 501.2, token_prefetched: true, private: 'drop' })).toMatchObject({ token_ms: 0, request_ms: 501.2, token_prefetched: true });
        for (const value of [undefined, null, '12', NaN, Infinity]) {
            const normalized = normalizeClientEvent({ event: EVENTS.SWITCH_VOTE, token_ms: value, request_ms: value, token_prefetched: value });
            expect(normalized.token_ms).toBeUndefined();
            expect(normalized.request_ms).toBeUndefined();
            expect(normalized.token_prefetched).toBeUndefined();
            expect(normalized.private).toBeUndefined();
        }
        expect(normalizeClientEvent({ event: EVENTS.SWITCH_VOTE, token_ms: -2, request_ms: -1, token_prefetched: false })).toMatchObject({ token_ms: 0, request_ms: 0, token_prefetched: false });
        expect(normalizeClientEvent({ event: EVENTS.VISIT, token_ms: 1, request_ms: 2, token_prefetched: true })).not.toHaveProperty('token_ms');
    });
    test('allowlists switch votes and normalizes source, destination and action', () => {
        for (const action of ['set', 'change', 'undo']) expect(normalizeClientEvent({ event: EVENTS.SWITCH_VOTE, subject: 'cursor', target: 'cline', action })).toMatchObject({ subject: 'cursor', target: 'cline', action });
        expect(normalizeClientEvent({ event: EVENTS.SWITCH_VOTE, subject: 'invalid@text', target: 'https://example.com', action: 'delete' })).toMatchObject({ subject: '', target: '', action: '' });
        expect(normalizeClientEvent({ event: EVENTS.VISIT, trigger: 'switch_share' })?.trigger).toBe('switch_share');
    });
    test('allowlists calendar prediction vote and bets-share actions', () => {
        for (const action of ['set', 'change', 'undo']) {
            expect(normalizeClientEvent({
                event: EVENTS.PREDICTION_VOTE,
                trigger: 'calendar',
                subject: 'prediction-agentic-bills',
                action,
            })).toMatchObject({ trigger: 'calendar', subject: 'prediction-agentic-bills', action });
        }
        expect(normalizeClientEvent({
            event: EVENTS.PREDICTION_VOTE,
            trigger: 'calendar',
            subject: 'bad@email',
            action: 'delete',
        })).toMatchObject({ trigger: 'calendar', subject: '', action: '' });
        for (const action of ['share', 'download', 'copy_link']) {
            expect(normalizeClientEvent({ event: EVENTS.PREDICTION_BETS_SHARE, trigger: 'calendar', action }))
                .toMatchObject({ trigger: 'calendar', action });
        }
        expect(normalizeClientEvent({ event: EVENTS.PREDICTION_BETS_SHARE, trigger: 'calendar', action: 'delete' })?.action).toBe('');
    });
    test('allowlists news next-step triggers and slug subjects', () => {
        for (const trigger of ['tool_card', 'tool_alternatives', 'next_brief', 'prev_brief']) {
            expect(normalizeClientEvent({ event: EVENTS.NEWS_NEXT_STEP_CLICK, trigger, subject: 'today-in-ai-2026-11-23' })).toMatchObject({
                event: 'news_next_step_click', trigger, subject: 'today-in-ai-2026-11-23',
            });
        }
        expect(normalizeClientEvent({ event: EVENTS.NEWS_NEXT_STEP_CLICK, trigger: 'unknown', subject: 'private@example.com' })).toMatchObject({ trigger: '', subject: '' });
        expect(normalizeClientEvent({ event: EVENTS.NEWS_NEXT_STEP_CLICK })).toMatchObject({ trigger: '', subject: '' });
    });

    test('allowlists blog tool click placements and slug subjects', () => {
        const event = EVENTS.BLOG_TOOL_CLICK;
        for (const trigger of ['tool_card', 'tool_alternatives']) {
            expect(normalizeClientEvent({ event, trigger, subject: 'cline' }))
                .toMatchObject({ event: 'blog_tool_click', trigger, subject: 'cline' });
        }
        expect(normalizeClientEvent({ event, trigger: 'next_brief', subject: 'private@example.com' })).toMatchObject({ trigger: '', subject: '' });
    });

    test('allowlists tool alternatives click placements and slug subjects', () => {
        const event = EVENTS.TOOL_ALTERNATIVES_CLICK;
        for (const trigger of ['top_pick', 'top_compare', 'top_all']) {
            expect(normalizeClientEvent({ event, trigger, subject: 'cursor' }))
                .toMatchObject({ event: 'tool_alternatives_click', trigger, subject: 'cursor' });
        }
        expect(normalizeClientEvent({ event, trigger: 'invalid', subject: 'private@example.com' }))
            .toMatchObject({ trigger: '', subject: '' });
        expect(normalizeClientEvent({ event })).toMatchObject({ trigger: '', subject: '' });
    });

    test('owns client eligibility, trigger, provider, and subject policy', () => {
        expect(normalizeClientEvent({
            event: EVENTS.GATE_BLOCKED,
            trigger: 'zap_btn',
            subject: 'cursor',
            provider: 'github',
        })).toMatchObject({
            event: 'gate_blocked',
            trigger: 'zap_btn',
            subject: 'cursor',
            provider: 'github',
        });
        expect(normalizeClientEvent({ event: EVENTS.SIGNIN_COMPLETED })).toBeNull();
        expect(normalizeClientEvent({ event: EVENTS.OUTBOUND_CLICK, subject: 'person@example.com' })?.subject).toBe('');
    });

    test('normalizes unknown attribution to the sidebar', () => {
        expect(sanitizeAuthTrigger('favorite_heart')).toBe('favorite_heart');
        expect(sanitizeAuthTrigger('follow_bell')).toBe('follow_bell');
        expect(sanitizeAuthTrigger('stack_add')).toBe('stack_add');
        expect(sanitizeAuthTrigger('ad_close')).toBe('ad_close');
        expect(sanitizeAuthTrigger('news_cta')).toBe('news_cta');
        expect(sanitizeAuthTrigger('directory_cta')).toBe('directory_cta');
        expect(sanitizeAuthTrigger('first_run')).toBe('sidebar');
    });

    test('guest favorites metrics do not capture tool slugs', () => {
        expect(normalizeClientEvent({ event: EVENTS.GUEST_FAVORITE_ADDED, subject: 'cursor' }))
            .toMatchObject({ event: 'guest_favorite_added', subject: '' });
        expect(normalizeClientEvent({ event: EVENTS.GUEST_FAVORITES_IMPORTED })).toBeNull();
    });

    test('accepts onboarding events with whitelisted triggers and step subjects', () => {
        expect(normalizeClientEvent({
            event: EVENTS.ONBOARDING_SHOWN,
            trigger: 'float',
        })).toMatchObject({ event: 'onboarding_shown', trigger: 'float', subject: '' });

        expect(normalizeClientEvent({
            event: EVENTS.ONBOARDING_STEP_COMPLETED,
            trigger: 'inline',
            subject: 'favorites',
        })).toMatchObject({ event: 'onboarding_step_completed', trigger: 'inline', subject: 'favorites' });

        expect(normalizeClientEvent({
            event: EVENTS.ONBOARDING_DISMISSED,
            trigger: 'modal',
            subject: 'cursor',
        })).toMatchObject({ event: 'onboarding_dismissed', trigger: '', subject: '' });

        expect(normalizeClientEvent({
            event: EVENTS.ONBOARDING_STEP_COMPLETED,
            trigger: 'unknown',
            subject: 'vote_stuffing',
        })?.subject).toBe('');
    });

    test('attributes sign-up starts to the workflow guide CTA', () => {
        expect(sanitizeAuthTrigger('workflow_guide')).toBe('workflow_guide');
        expect(normalizeClientEvent({ event: EVENTS.SIGNIN_STARTED, trigger: 'workflow_guide', provider: 'github' }))
            .toMatchObject({ trigger: 'workflow_guide', provider: 'github' });
    });

    test('accepts ad-close prompt events keyed by ad style', () => {
        expect(normalizeClientEvent({ event: EVENTS.AD_CLOSED, trigger: 'stickybox', subject: 'cursor' }))
            .toMatchObject({ event: 'ad_closed', trigger: 'stickybox', subject: '' });
        expect(normalizeClientEvent({ event: EVENTS.AD_PROMPT_SHOWN, trigger: 'fixedfooter' })?.trigger).toBe('fixedfooter');
        expect(normalizeClientEvent({ event: EVENTS.AD_PROMPT_DISMISSED, trigger: 'banner' })?.trigger).toBe('');
    });

    test('accepts visit events with a referrer host and ref source', () => {
        expect(normalizeClientEvent({ event: EVENTS.VISIT, trigger: 'badge', subject: 'GitHub.com' }))
            .toMatchObject({ event: 'visit', trigger: 'badge', subject: 'github.com' });
        expect(normalizeClientEvent({ event: EVENTS.VISIT, trigger: 'spam', subject: 'https://x.com/path' }))
            .toMatchObject({ event: 'visit', trigger: '', subject: '' });
        expect(normalizeClientEvent({ event: EVENTS.VISIT, subject: 'localhost' })?.subject).toBe('');
    });

    test('records directory link copies and visits without accepting URLs as subjects', () => {
        expect(normalizeClientEvent({ event: EVENTS.DIRECTORY_LINK_COPIED, trigger: 'tool_share', subject: 'cursor' }))
            .toMatchObject({ event: 'directory_link_copied', trigger: 'tool_share', subject: 'cursor' });
        expect(normalizeClientEvent({ event: EVENTS.DIRECTORY_LINK_COPIED, trigger: 'other', subject: 'https://x.com/' }))
            .toMatchObject({ trigger: '', subject: '' });
        expect(normalizeClientEvent({ event: EVENTS.VISIT, trigger: 'category_share' })?.trigger).toBe('category_share');
    });
});
