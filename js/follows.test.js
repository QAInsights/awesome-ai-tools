import { afterEach, describe, expect, test } from 'bun:test';

const originalFetch = global.fetch;
let moduleId = 0;

function jsonResponse(follows) {
    return new Response(JSON.stringify({ follows }), {
        headers: { 'Content-Type': 'application/json' },
    });
}

afterEach(() => {
    global.fetch = originalFetch;
    delete global.document;
});

describe('follows UI', () => {
    test('never renders stale follows as active while signed out', async () => {
        let authenticated = true;
        const classes = new Set();
        const attributes = new Map();
        const button = {
            dataset: { toolSlug: 'cursor', toolName: 'Cursor' },
            classList: {
                toggle: (token, force) => force ? classes.add(token) : classes.delete(token),
            },
            querySelector: () => null,
            setAttribute: (name, value) => attributes.set(name, value),
            title: '',
        };
        global.document = {
            addEventListener: () => {},
            querySelectorAll: () => [button],
        };
        global.fetch = async () => jsonResponse([{ slug: 'cursor', createdAt: 20 }]);
        const follows = await import(`./follows.js?test=${++moduleId}`);
        follows.initFollows({ isAuthenticated: () => authenticated });
        await follows.loadFollows();
        expect(classes.has('followed')).toBe(true);
        expect(attributes.get('aria-label')).toBe('Unfollow Cursor');
        expect(button.title).toBe('Get email updates about Cursor');

        authenticated = false;
        follows.refreshFollowButtons();

        expect(classes.has('followed')).toBe(false);
        expect(attributes.get('aria-pressed')).toBe('false');
        expect(attributes.get('aria-label')).toBe('Sign in to follow Cursor');
        expect(button.title).toBe('Get email updates about Cursor');
    });

    test('the top-pick toggle uses its visible text as its accessible name', async () => {
        const labelEl = { textContent: '' };
        const attributes = new Map();
        const button = {
            dataset: {
                toolSlug: 'cursor',
                toolName: 'Cursor',
                followPlacement: 'answer',
                followDefault: 'Email me when Cursor changes',
                followActive: 'Following Cursor',
            },
            classList: { toggle() {} },
            querySelector: selector => selector === '[data-follow-label]' ? labelEl : null,
            setAttribute: (name, value) => attributes.set(name, value),
        };
        global.document = {
            addEventListener() {},
            querySelectorAll: () => [button],
        };
        global.fetch = async () => jsonResponse([{ slug: 'cursor', createdAt: 20 }]);
        const follows = await import(`./follows.js?test=${++moduleId}`);
        follows.initFollows({ isAuthenticated: () => true });

        expect(labelEl.textContent).toBe('Email me when Cursor changes');
        expect(button.title).toBe('Get email updates about Cursor');
        expect(attributes.get('aria-pressed')).toBe('false');
        expect(attributes.has('aria-label')).toBe(false);

        await follows.loadFollows();
        expect(labelEl.textContent).toBe('Following Cursor');
        expect(button.title).toBe('Stop email updates about Cursor');
        expect(attributes.get('aria-pressed')).toBe('true');
        expect(attributes.has('aria-label')).toBe(false);

        follows.clearFollows();
        expect(button.title).toBe('Get email updates about Cursor');
    });

    test('renders custom follow button labels when data-follow-default and data-follow-active are set', async () => {
        let authenticated = true;
        const labelEl = { textContent: '' };
        const button = {
            dataset: {
                toolSlug: 'cursor',
                toolName: 'Cursor',
                followDefault: 'Notify me of price changes',
                followActive: 'Price alerts active',
            },
            classList: { toggle: () => {} },
            querySelector: selector => selector === '[data-follow-label]' ? labelEl : null,
            setAttribute: () => {},
            title: '',
        };
        global.document = {
            addEventListener: () => {},
            querySelectorAll: () => [button],
        };
        global.fetch = async () => jsonResponse([{ slug: 'cursor', createdAt: 20 }]);
        const follows = await import(`./follows.js?test=${++moduleId}`);
        follows.initFollows({ isAuthenticated: () => authenticated });
        await follows.loadFollows();
        expect(labelEl.textContent).toBe('Price alerts active');

        authenticated = false;
        follows.refreshFollowButtons();
        expect(labelEl.textContent).toBe('Notify me of price changes');
    });
});
