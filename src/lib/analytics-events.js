const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const hostPattern = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/;

const subjectPolicies = {
    none: () => '',
    slug(value) {
        const subject = typeof value === 'string' ? value.slice(0, 128) : '';
        return slugPattern.test(subject) ? subject : '';
    },
    comparison(value) {
        const subject = typeof value === 'string' ? value.slice(0, 128) : '';
        const parts = subject.split(',');
        return parts.length > 0 && parts.length <= 3 && parts.every(part => slugPattern.test(part))
            ? parts.join(',')
            : '';
    },
    host(value) {
        const subject = typeof value === 'string' ? value.slice(0, 128).toLowerCase() : '';
        return hostPattern.test(subject) ? subject : '';
    },
    onboardingStep(value) {
        return ONBOARDING_STEP_SUBJECTS.includes(value) ? value : '';
    },
};

export const TOP_PICK_ALERT_TRIGGER = 'top_pick_alert_cta';
export const AUTH_TRIGGERS = Object.freeze(['sidebar', 'favorite_heart', 'follow_bell', 'zap_btn', 'ad_close', 'stack_add', 'news_cta', 'browse_gate', 'one_tap', 'tool_email', 'directory_cta', 'workflow_guide', 'top_pick_alert', TOP_PICK_ALERT_TRIGGER]);

export function normalizeTopPickAlertPlacement(value) {
    return value === 'answer' || value === 'row' ? value : '';
}
export const AD_STYLES = Object.freeze(['stickybox', 'fixedfooter']);
export const BROWSE_GATE_SURFACES = Object.freeze(['wall', 'nudge']);
export const OUTBOUND_TRIGGERS = Object.freeze(['tool_card', 'tool_detail', 'comparison', 'category', 'unknown']);
export const NEWS_NEXT_STEP_TRIGGERS = Object.freeze(['tool_card', 'tool_alternatives', 'tool_pricing', 'tool_compare', 'next_brief', 'prev_brief']);
export const BLOG_TOOL_TRIGGERS = Object.freeze(['tool_card', 'tool_alternatives']);
export const TOOL_ALTERNATIVES_TRIGGERS = Object.freeze(['top_pick', 'top_compare', 'top_all']);
export const CALENDAR_DOWNLOAD_TRIGGERS = Object.freeze([
    'pdf_letter', 'pdf_a4', 'ics_events', 'ics_history', 'csv', 'json', 'print_letter', 'print_a4',
    'subscribe_events_apple', 'subscribe_events_google', 'subscribe_events_outlook', 'subscribe_events_copy',
    'subscribe_history_apple', 'subscribe_history_google', 'subscribe_history_outlook', 'subscribe_history_copy',
    'embed_copy_html', 'embed_copy_markdown',
]);
export const CALENDAR_VIEW_TRIGGERS = Object.freeze(['day', 'week', 'month', 'year', 'schedule', 'today', 'surprise']);
export const CALENDAR_SEARCH_TRIGGERS = Object.freeze(['results', 'no_results', 'selected']);
export const ONBOARDING_TRIGGERS = Object.freeze(['inline', 'float', 'unknown']);
export const ONBOARDING_STEP_SUBJECTS = Object.freeze(['favorites', 'follows', 'badge']);
export const DIRECTORY_SHARE_SOURCES = Object.freeze({ tool: 'tool_share', category: 'category_share', switch: 'switch_share', drop: 'drop_share', compare: 'compare_share' });
export const REF_SOURCES = Object.freeze(['badge', 'newsletter', 'social', 'other', ...Object.values(DIRECTORY_SHARE_SOURCES)]);
export const ANALYTICS_PROVIDERS = Object.freeze(['github', 'google', 'dev', 'email']);

export const EVENTS = Object.freeze({
    SIGNIN_COMPLETED: 'signin_completed',
    SIGNOUT: 'signout',
    FAVORITE_ADDED: 'favorite_added',
    FAVORITE_REMOVED: 'favorite_removed',
    GUEST_FAVORITE_ADDED: 'guest_favorite_added',
    GUEST_FAVORITES_IMPORTED: 'guest_favorites_imported',
    STACK_CREATED: 'stack_created',
    STACK_PUBLISHED: 'stack_published',
    FOLLOW_ADDED: 'follow_added',
    FOLLOW_REMOVED: 'follow_removed',
    AUTH_ERROR: 'auth_error',
    SIGNIN_MODAL_SHOWN: 'signin_modal_shown',
    SIGNIN_STARTED: 'signin_started',
    GATE_BLOCKED: 'gate_blocked',
    ZAP_CAST: 'zap_cast',
    SWITCH_VOTE: 'switch_vote',
    TOP_PICK_ALERT_SHOWN: 'top_pick_alert_shown',
    TOP_PICK_ALERT_CLICKED: 'top_pick_alert_clicked',
    PREDICTION_VOTE: 'prediction_vote',
    PREDICTION_BETS_SHARE: 'prediction_bets_share',
    OUTBOUND_CLICK: 'outbound_click',
    NEWS_NEXT_STEP_CLICK: 'news_next_step_click',
    TOOL_ALTERNATIVES_CLICK: 'tool_alternatives_click',
    BLOG_TOOL_CLICK: 'blog_tool_click',
    CALENDAR_DOWNLOAD: 'calendar_download',
    CALENDAR_VIEW: 'calendar_view',
    CALENDAR_SEARCH: 'calendar_search',
    COMPARE_BUILT: 'compare_built',
    ONBOARDING_SHOWN: 'onboarding_shown',
    ONBOARDING_DISMISSED: 'onboarding_dismissed',
    ONBOARDING_STEP_COMPLETED: 'onboarding_step_completed',
    BADGE_REFERRAL: 'badge_referral',
    AD_CLOSED: 'ad_closed',
    AD_PROMPT_SHOWN: 'ad_prompt_shown',
    AD_PROMPT_DISMISSED: 'ad_prompt_dismissed',
    BROWSE_GATE_SHOWN: 'browse_gate_shown',
    BROWSE_GATE_DISMISSED: 'browse_gate_dismissed',
    ONE_TAP_PROMPTED: 'one_tap_prompted',
    TOOL_RESULT_EMAILED: 'tool_result_emailed',
    DIRECTORY_LINK_COPIED: 'directory_link_copied',
    VISIT: 'visit',
});

export const EVENT_CATALOG = Object.freeze({
    [EVENTS.SIGNIN_COMPLETED]: { client: false, triggers: AUTH_TRIGGERS, subject: subjectPolicies.none },
    [EVENTS.SIGNOUT]: { client: false, triggers: [], subject: subjectPolicies.none },
    [EVENTS.FAVORITE_ADDED]: { client: false, triggers: ['favorite_heart'], subject: subjectPolicies.slug },
    [EVENTS.FAVORITE_REMOVED]: { client: false, triggers: ['favorite_heart'], subject: subjectPolicies.slug },
    [EVENTS.GUEST_FAVORITE_ADDED]: { client: true, triggers: [], subject: subjectPolicies.none },
    [EVENTS.GUEST_FAVORITES_IMPORTED]: { client: false, triggers: [], subject: subjectPolicies.none },
    [EVENTS.STACK_CREATED]: { client: false, triggers: [], subject: subjectPolicies.slug },
    [EVENTS.STACK_PUBLISHED]: { client: false, triggers: [], subject: subjectPolicies.slug },
    [EVENTS.FOLLOW_ADDED]: { client: false, triggers: ['follow_bell', TOP_PICK_ALERT_TRIGGER], subject: subjectPolicies.slug },
    [EVENTS.FOLLOW_REMOVED]: { client: false, triggers: ['follow_bell'], subject: subjectPolicies.slug },
    [EVENTS.AUTH_ERROR]: { client: false, triggers: AUTH_TRIGGERS, subject: value => typeof value === 'string' ? value.slice(0, 128) : '' },
    [EVENTS.SIGNIN_MODAL_SHOWN]: { client: true, triggers: AUTH_TRIGGERS, subject: subjectPolicies.none },
    [EVENTS.SIGNIN_STARTED]: { client: true, triggers: AUTH_TRIGGERS, subject: subjectPolicies.none },
    [EVENTS.GATE_BLOCKED]: { client: true, triggers: ['favorite_heart', 'follow_bell', 'zap_btn', 'news_cta', 'browse_gate', 'tool_email'], subject: subjectPolicies.slug },
    [EVENTS.ZAP_CAST]: { client: true, triggers: ['zap_btn'], subject: subjectPolicies.slug },
    [EVENTS.SWITCH_VOTE]: { client: true, triggers: ['alternatives'], subject: subjectPolicies.slug },
    [EVENTS.TOP_PICK_ALERT_SHOWN]: { client: true, triggers: ['top_pick_alert', TOP_PICK_ALERT_TRIGGER], subject: subjectPolicies.slug },
    [EVENTS.TOP_PICK_ALERT_CLICKED]: { client: true, triggers: [TOP_PICK_ALERT_TRIGGER], subject: subjectPolicies.slug },
    [EVENTS.PREDICTION_VOTE]: { client: true, triggers: ['calendar'], subject: subjectPolicies.slug },
    [EVENTS.PREDICTION_BETS_SHARE]: { client: true, triggers: ['calendar'], subject: subjectPolicies.none },
    [EVENTS.OUTBOUND_CLICK]: { client: true, triggers: OUTBOUND_TRIGGERS, subject: subjectPolicies.slug },
    [EVENTS.NEWS_NEXT_STEP_CLICK]: { client: true, triggers: NEWS_NEXT_STEP_TRIGGERS, subject: subjectPolicies.slug },
    [EVENTS.TOOL_ALTERNATIVES_CLICK]: { client: true, triggers: TOOL_ALTERNATIVES_TRIGGERS, subject: subjectPolicies.slug },
    [EVENTS.BLOG_TOOL_CLICK]: { client: true, triggers: BLOG_TOOL_TRIGGERS, subject: subjectPolicies.slug },
    [EVENTS.CALENDAR_DOWNLOAD]: { client: true, triggers: CALENDAR_DOWNLOAD_TRIGGERS, subject: subjectPolicies.slug },
    [EVENTS.CALENDAR_VIEW]: { client: true, triggers: CALENDAR_VIEW_TRIGGERS, subject: subjectPolicies.slug },
    [EVENTS.CALENDAR_SEARCH]: { client: true, triggers: CALENDAR_SEARCH_TRIGGERS, subject: subjectPolicies.none },
    [EVENTS.COMPARE_BUILT]: { client: true, triggers: ['comparison'], subject: subjectPolicies.comparison },
    [EVENTS.ONBOARDING_SHOWN]: { client: true, triggers: ONBOARDING_TRIGGERS, subject: subjectPolicies.none },
    [EVENTS.ONBOARDING_DISMISSED]: { client: true, triggers: ONBOARDING_TRIGGERS, subject: subjectPolicies.none },
    [EVENTS.ONBOARDING_STEP_COMPLETED]: { client: true, triggers: ONBOARDING_TRIGGERS, subject: subjectPolicies.onboardingStep },
    [EVENTS.BADGE_REFERRAL]: { client: true, triggers: ['tool_page', 'home'], subject: subjectPolicies.slug },
    [EVENTS.AD_CLOSED]: { client: true, triggers: AD_STYLES, subject: subjectPolicies.none },
    [EVENTS.AD_PROMPT_SHOWN]: { client: true, triggers: AD_STYLES, subject: subjectPolicies.none },
    [EVENTS.AD_PROMPT_DISMISSED]: { client: true, triggers: AD_STYLES, subject: subjectPolicies.none },
    [EVENTS.BROWSE_GATE_SHOWN]: { client: true, triggers: BROWSE_GATE_SURFACES, subject: subjectPolicies.none },
    [EVENTS.BROWSE_GATE_DISMISSED]: { client: true, triggers: BROWSE_GATE_SURFACES, subject: subjectPolicies.none },
    [EVENTS.ONE_TAP_PROMPTED]: { client: true, triggers: ['one_tap'], subject: subjectPolicies.none },
    [EVENTS.TOOL_RESULT_EMAILED]: { client: false, triggers: [], subject: subjectPolicies.slug },
    [EVENTS.DIRECTORY_LINK_COPIED]: { client: true, triggers: Object.values(DIRECTORY_SHARE_SOURCES), subject: subjectPolicies.slug },
    // One per browser session: trigger = ?ref= source, subject = external referrer host.
    [EVENTS.VISIT]: { client: true, triggers: REF_SOURCES, subject: subjectPolicies.host },
});

export function sanitizeAuthTrigger(value) {
    return AUTH_TRIGGERS.includes(value) ? value : 'sidebar';
}

export function normalizeEventFields(event, input = {}) {
    const definition = EVENT_CATALOG[event];
    if (!definition) return null;
    const finite = value => typeof value === 'number' && Number.isFinite(value) ? Math.max(0, value) : undefined;
    return {
        ...input,
        trigger: definition.triggers.includes(input.trigger) ? input.trigger : '',
        subject: definition.subject(input.subject),
        provider: ANALYTICS_PROVIDERS.includes(input.provider) ? input.provider : '',
        value: finite(input.value),
        durationMs: finite(input.durationMs),
        ...([EVENTS.TOP_PICK_ALERT_SHOWN, EVENTS.TOP_PICK_ALERT_CLICKED, EVENTS.FOLLOW_ADDED].includes(event) ? {
            placement: input.trigger === TOP_PICK_ALERT_TRIGGER ? normalizeTopPickAlertPlacement(input.placement) : '',
        } : {}),
        ...(event === EVENTS.SWITCH_VOTE ? {
            target: subjectPolicies.slug(input.target),
            action: ['set', 'change', 'undo'].includes(input.action) ? input.action : '',
            token_ms: finite(input.token_ms),
            request_ms: finite(input.request_ms),
            token_prefetched: typeof input.token_prefetched === 'boolean' ? input.token_prefetched : undefined,
        } : {}),
        ...(event === EVENTS.PREDICTION_VOTE ? {
            action: ['set', 'change', 'undo'].includes(input.action) ? input.action : '',
        } : {}),
        ...(event === EVENTS.PREDICTION_BETS_SHARE ? {
            action: ['share', 'download', 'copy_link'].includes(input.action) ? input.action : '',
        } : {}),
    };
}

export function normalizeClientEvent(input) {
    if (!input || typeof input !== 'object' || !EVENT_CATALOG[input.event]?.client) return null;
    const fields = normalizeEventFields(input.event, input);
    return {
        event: input.event,
        anonId: typeof input.anonId === 'string' ? input.anonId.slice(0, 128) : '',
        trigger: fields.trigger,
        subject: fields.subject,
        provider: fields.provider,
        variant: typeof input.variant === 'string' ? input.variant.slice(0, 64) : '',
        value: fields.value,
        durationMs: fields.durationMs,
        ...(fields.placement ? { placement: fields.placement } : {}),
        ...(input.event === EVENTS.SWITCH_VOTE ? { target: fields.target, action: fields.action, token_ms: fields.token_ms, request_ms: fields.request_ms, token_prefetched: fields.token_prefetched } : {}),
        ...([EVENTS.PREDICTION_VOTE, EVENTS.PREDICTION_BETS_SHARE].includes(input.event) ? { action: fields.action } : {}),
    };
}
