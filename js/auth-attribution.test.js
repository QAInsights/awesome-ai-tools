import { describe, expect, test } from 'bun:test';
import { createAuthAttribution } from './auth-attribution.js';

function memoryStorage() {
    const values = new Map();
    return {
        getItem: key => values.get(key) ?? null,
        setItem: (key, value) => values.set(key, value),
        removeItem: key => values.delete(key),
    };
}

describe('auth attribution', () => {
    test('stores the starting URL and visitor PostHog session alongside the trigger', () => {
        const writes = [];
        const documentRef = { set cookie(value) { writes.push(value); } };
        const attribution = createAuthAttribution({ storage: memoryStorage(), documentRef, locationRef: { href: 'https://ai.dosa.dev/tools/grok-build?input=private&ref=tool_share&utm_source=chat#private', protocol: 'https:' }, sessionId: () => 'session-123' });
        attribution.begin('browse_gate');
        const context = JSON.parse(decodeURIComponent(writes[0].split(';')[0].split('=')[1]));
        expect(context).toEqual({ url: 'https://ai.dosa.dev/tools/grok-build?ref=tool_share&utm_source=chat', sessionId: 'session-123' });
        expect(writes[1]).toContain('aat_auth_trigger=browse_gate');
    });
    test('keeps a trigger across a page redirect and writes one shared cookie', () => {
        const storage = memoryStorage();
        const firstLocation = { href: '', protocol: 'https:' };
        createAuthAttribution({ storage, documentRef: {}, locationRef: firstLocation }).open('favorite_heart');
        expect(firstLocation.href).toBe('/?signin=1');

        const documentRef = { cookie: '', getElementById: () => null };
        const attribution = createAuthAttribution({ storage, documentRef, locationRef: { protocol: 'https:' } });
        expect(attribution.begin()).toBe('favorite_heart');
        expect(documentRef.cookie).toContain('aat_auth_trigger=favorite_heart');
    });

    test('uses sidebar for unknown triggers', () => {
        const attribution = createAuthAttribution({
            storage: memoryStorage(),
            documentRef: {},
            locationRef: { protocol: 'http:' },
        });
        attribution.setPending('unknown');
        expect(attribution.begin()).toBe('sidebar');
    });

    test('keeps a follow subject with its trigger until the modal opens', () => {
        const attribution = createAuthAttribution({
            storage: memoryStorage(),
            documentRef: {},
            locationRef: { protocol: 'https:', href: '' },
        });

        attribution.setPending('follow_bell', 'Grok Build');
        expect(attribution.begin()).toBe('follow_bell');
        expect(attribution.subject()).toBe('Grok Build');
        attribution.clear();
        expect(attribution.subject()).toBe('');
    });

    test('preserves a subject only when reopening the same pending trigger without a new subject', () => {
        const storage = memoryStorage();
        const locationRef = { protocol: 'https:', href: '' };
        const attribution = createAuthAttribution({ storage, documentRef: {}, locationRef });

        attribution.setPending('follow_bell', 'Grok Build');
        attribution.open('follow_bell');
        expect(attribution.subject()).toBe('Grok Build');

        attribution.open('news_cta');
        expect(attribution.subject()).toBe('');

        attribution.open('follow_bell', 'Copilot');
        expect(attribution.subject()).toBe('Copilot');
    });
});
