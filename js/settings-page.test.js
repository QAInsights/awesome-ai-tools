import { afterEach, beforeEach, describe, expect, test } from 'bun:test';

let originalFetch;

function makeElement(initialClasses = []) {
    const classes = new Set(initialClasses);
    const attributes = {};
    const listeners = {};
    const child = {
        classList: {
            toggle: (token, force) => force ? classes.add(token) : classes.delete(token),
        },
    };
    return {
        classList: {
            add: token => classes.add(token),
            remove: token => classes.delete(token),
            toggle: (token, force) => force ? classes.add(token) : classes.delete(token),
            contains: token => classes.has(token),
        },
        setAttribute: (name, value) => { attributes[name] = value; },
        getAttribute: name => attributes[name],
        addEventListener: (name, listener) => { listeners[name] = listener; },
        dispatch: async (name, ...args) => listeners[name]?.(...args),
        querySelector: () => child,
        textContent: '',
        value: '',
        href: '',
        disabled: false,
        attributes,
    };
}

describe('settings page bootstrap', () => {
    let elements;

    beforeEach(() => {
        originalFetch = global.fetch;
        elements = {
            settingsLoading: makeElement(),
            settingsSignedOut: makeElement(['hidden']),
            settingsError: makeElement(['hidden']),
            notificationsCard: makeElement(['hidden']),
            notificationEmailToggle: makeElement(),
            notificationNewsToggle: makeElement(),
            notificationWeeklyDigestToggle: makeElement(),
            notificationEmail: makeElement(),
            notificationEmailWarning: makeElement(['hidden']),
        };
        global.document = {
            addEventListener: () => {},
            getElementById: id => elements[id] ?? null,
        };
        global.window = { location: { href: '' } };
    });

    afterEach(() => {
        delete global.document;
        delete global.window;
        global.fetch = originalFetch;
    });

    test('loads preferences for an authenticated user and updates the toggle', async () => {
        const authManager = {
            isAuthenticated: () => true,
            initialize: async () => {},
            getCurrentUser: () => ({ id: 'github:123' }),
            onAuthChange: () => {},
        };
        let savedValue = null;
        const notificationsApi = {
            getPrefs: async () => ({ emailEnabled: true, newsEnabled: true, email: 'ada@example.com', emailVerified: true }),
            setEmailEnabled: async value => {
                savedValue = value;
                return { emailEnabled: value, newsEnabled: true, email: 'ada@example.com', emailVerified: true };
            },
            setNewsEnabled: async value => ({
                emailEnabled: true,
                newsEnabled: value,
                email: 'ada@example.com',
                emailVerified: true,
            }),
            setWeeklyDigestEnabled: async value => ({
                emailEnabled: false,
                newsEnabled: false,
                weeklyDigestEnabled: value,
                email: 'ada@example.com',
                emailVerified: true,
            }),
        };
        const { initializeSettingsPage } = await import(`./settings-page.js?test=${Date.now()}`);
        await initializeSettingsPage({ authManager, notificationsApi });

        expect(elements.notificationsCard.classList.contains('hidden')).toBe(false);
        expect(elements.notificationEmail.textContent).toBe('ada@example.com');
        expect(elements.notificationEmailToggle.attributes['aria-checked']).toBe('true');
        await elements.notificationEmailToggle.dispatch('click');
        expect(savedValue).toBe(false);
        expect(elements.notificationEmailToggle.attributes['aria-checked']).toBe('false');
        expect(elements.notificationNewsToggle.attributes['aria-checked']).toBe('true');
        await elements.notificationNewsToggle.dispatch('click');
        expect(elements.notificationNewsToggle.attributes['aria-checked']).toBe('false');
        expect(elements.notificationWeeklyDigestToggle.attributes['aria-checked']).toBe('false');
        await elements.notificationWeeklyDigestToggle.dispatch('click');
        expect(elements.notificationWeeklyDigestToggle.attributes['aria-checked']).toBe('true');
    });

    test('shows readable username-change and rate-limit messages', async () => {
        elements.publicProfileCard = makeElement(['hidden']);
        elements.publicProfileSignedOut = makeElement(['hidden']);
        elements.publicProfileForm = makeElement();
        elements.publicUsername = makeElement();
        elements.savePublicUsername = makeElement();
        elements.publicProfileStatus = makeElement();
        elements.publicProfileLink = makeElement(['hidden']);
        let updateError = 'username_change_limit';
        global.fetch = async (_url, options = {}) => new Response(
            JSON.stringify(options.method === 'PUT'
                ? { error: updateError }
                : { username: 'test-user', suggestion: 'test-user' }),
            { status: options.method === 'PUT' ? (updateError === 'rate_limited' ? 429 : 409) : 200 },
        );
        const authManager = {
            isAuthenticated: () => true,
            initialize: async () => {},
            getCurrentUser: () => ({ id: 'github:123' }),
            onAuthChange: () => {},
        };
        const notificationsApi = {
            getPrefs: async () => ({ emailEnabled: false, newsEnabled: false, email: '', emailVerified: false }),
            setEmailEnabled: async () => ({}),
            setNewsEnabled: async () => ({}),
        };
        const { initializeSettingsPage } = await import(`./settings-page.js?test=${Date.now()}`);
        await initializeSettingsPage({ authManager, notificationsApi });

        await elements.publicProfileForm.dispatch('submit', { preventDefault() {} });

        expect(elements.publicProfileStatus.textContent).toContain('limit of five username changes');
        expect(elements.publicProfileStatus.textContent).not.toContain('username_change_limit');

        updateError = 'rate_limited';
        await elements.publicProfileForm.dispatch('submit', { preventDefault() {} });
        expect(elements.publicProfileStatus.textContent).toBe('Too many changes. Wait a minute and try again.');
    });
});
