import { afterEach, beforeEach, expect, mock, setSystemTime, test } from 'bun:test';
import { createTestDatabase } from '../../../src/lib/server/test-d1-adapter';
import { createUserSession } from '../../../src/lib/server/user-session';

let database: ReturnType<typeof createTestDatabase>;
let unavailable = false;
let limited = false;
const limitKeys: string[] = [];

mock.module('cloudflare:workers', () => ({
    env: {
        get DB() {
            return unavailable ? undefined : database.db;
        },
        EVENT_RSVP_WRITE_LIMITER: {
            limit: async ({ key }: { key: string }) => {
                limitKeys.push(key);
                return { success: !limited };
            },
        },
    },
}));

const { GET, PUT, DELETE } = await import('../../../src/pages/api/calendar/[year]/events/[id]/rsvp');

const id = 'nvidia-gtc-2027-in-san-jose';
const year = '2027';

beforeEach(() => {
    setSystemTime(new Date('2027-01-01T00:00:00Z'));
    database = createTestDatabase();
    unavailable = false;
    limited = false;
    limitKeys.length = 0;
});

afterEach(() => {
    setSystemTime();
    database.sqlite.close();
});

async function signIn(providerUserId: string) {
    const { token } = await createUserSession(database.db, {
        provider: 'github', providerUserId, name: 'Test User',
        email: null, picture: null, githubUsername: null, emailVerified: false,
    });
    return token;
}

function context(method: string, token?: string, {
    eventId = id, eventYear = year, origin = 'https://ai.dosa.dev',
} = {}) {
    return {
        request: new Request(`https://ai.dosa.dev/api/calendar/${eventYear}/events/${eventId}/rsvp`, {
            method, headers: { Origin: origin },
        }),
        cookies: { get: () => token ? { value: token } : undefined },
        params: { year: eventYear, id: eventId },
    } as never;
}

async function expectRsvp(response: Response, count: number, going: boolean) {
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect(await response.json()).toEqual({ count, going });
}

test('GET returns empty or aggregate counts and exposes only the viewer’s own RSVP', async () => {
    await expectRsvp(await GET(context('GET')), 0, false);
    const mine = await signIn('1');
    const another = await signIn('2');
    await expectRsvp(await PUT(context('PUT', mine)), 1, true);
    await expectRsvp(await GET(context('GET', mine)), 1, true);
    await expectRsvp(await GET(context('GET', another)), 1, false);
    await expectRsvp(await GET(context('GET')), 1, false);
    expect(limitKeys).toEqual(['github:1']);
});

test('PUT and DELETE require a session and block requests from other origins', async () => {
    expect((await PUT(context('PUT'))).status).toBe(401);
    expect((await DELETE(context('DELETE'))).status).toBe(401);
    const token = await signIn('1');
    const options = { origin: 'https://example.com' };
    expect((await PUT(context('PUT', token, options))).status).toBe(403);
    expect((await DELETE(context('DELETE', token, options))).status).toBe(403);
    expect(limitKeys).toEqual([]);
});

test('PUT and DELETE are idempotent and use the same per-user limiter', async () => {
    const mine = await signIn('1');
    const another = await signIn('2');
    await expectRsvp(await PUT(context('PUT', mine)), 1, true);
    await expectRsvp(await PUT(context('PUT', mine)), 1, true);
    await expectRsvp(await PUT(context('PUT', another)), 2, true);
    await expectRsvp(await DELETE(context('DELETE', mine)), 1, false);
    await expectRsvp(await DELETE(context('DELETE', mine)), 1, false);
    await expectRsvp(await GET(context('GET', another)), 1, true);
    expect(limitKeys).toEqual(['github:1', 'github:1', 'github:2', 'github:1', 'github:1']);
});

test('limited writes leave RSVPs unchanged', async () => {
    const token = await signIn('1');
    limited = true;
    const response = await PUT(context('PUT', token));
    expect(response.status).toBe(429);
    expect(response.headers.get('Retry-After')).toBe('60');
    await expectRsvp(await GET(context('GET', token)), 0, false);
    limited = false;
    await expectRsvp(await PUT(context('PUT', token)), 1, true);
    limited = true;
    expect((await DELETE(context('DELETE', token))).status).toBe(429);
    await expectRsvp(await GET(context('GET', token)), 1, true);
});

test('rejects invalid years and unknown, historical, predicted, expected, or non-conference events', async () => {
    for (const options of [
        { eventYear: '02027' }, { eventYear: '2026' }, { eventId: 'unknown' },
        { eventId: 'clip-connects-text-and-images-2021' }, { eventId: 'prediction-agent-consumer-law' },
        { eventId: 'ajcai-2027-in-sydney' }, { eventId: 'openai-gpt-4o-and-4-1-api-retirement' },
    ]) {
        expect((await GET(context('GET', undefined, options))).status).toBe(404);
        expect((await PUT(context('PUT', undefined, options))).status).toBe(404);
        expect((await DELETE(context('DELETE', undefined, options))).status).toBe(404);
    }
});

test('accepts announced conferences and rejects conferences once their start day has passed', async () => {
    await expectRsvp(await GET(context('GET', undefined, { eventId: 'microsoft-build-in-san-francisco' })), 0, false);
    setSystemTime(new Date('2027-03-15T23:59:59Z'));
    await expectRsvp(await GET(context('GET')), 0, false);
    setSystemTime(new Date('2027-03-16T00:00:00Z'));
    expect((await GET(context('GET'))).status).toBe(404);
});

test('an unavailable database returns an uncached 503', async () => {
    unavailable = true;
    const response = await GET(context('GET'));
    expect(response.status).toBe(503);
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
});
