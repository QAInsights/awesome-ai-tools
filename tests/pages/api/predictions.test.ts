import { afterAll, beforeEach, expect, mock, test } from 'bun:test';
import { EVENTS } from '../../../src/lib/calendar/data';
import { createTestDatabase } from '../../../src/lib/server/test-d1-adapter';
import { hashSwitchIdentity } from '../../../src/lib/server/switch-voter';

let database = createTestDatabase();
let user: { id: string } | null = null;
let allows = true;
let verified = true;
let secret = 'test-secret';
let limitKeys: string[] = [];
let verificationCalls = 0;

mock.module('../../../src/lib/server/route-auth', () => ({
    getCookieSessionUser: async () => user,
}));
mock.module('../../../src/lib/server/runtime-env', () => ({
    requireDatabase: () => database.db,
    getPredictionWriteLimiter: () => ({ limit: async ({ key }: { key: string }) => {
        limitKeys.push(key);
        return { success: allows };
    } }),
    getTurnstileSecret: () => secret,
}));
mock.module('../../../src/lib/server/turnstile', () => ({
    verifyTurnstile: async () => {
        verificationCalls++;
        return verified;
    },
}));

const { GET, POST } = await import('../../../src/pages/api/v1/predictions');
const prediction = EVENTS.find(event => event.confidence === 'prediction')!.id;

afterAll(() => {
    database.sqlite.close();
    mock.restore();
});

beforeEach(() => {
    database.sqlite.close();
    database = createTestDatabase();
    user = null;
    allows = true;
    verified = true;
    secret = 'test-secret';
    limitKeys = [];
    verificationCalls = 0;
});

function context(body?: unknown, { origin = 'https://ai.dosa.dev', cookie = '' } = {}) {
    const values = new Map(cookie ? [['aat_switch_voter', cookie]] : []);
    const sets: Array<{ name: string; value: string; options: Record<string, unknown> }> = [];
    return {
        request: new Request('https://ai.dosa.dev/api/v1/predictions', body === undefined ? {} : {
            method: 'POST',
            headers: { Origin: origin, 'Content-Type': 'application/json', 'CF-Connecting-IP': '192.0.2.1' },
            body: JSON.stringify(body),
        }),
        cookies: {
            get: (name: string) => values.has(name) ? { value: values.get(name) } : undefined,
            set: (name: string, value: string, options: Record<string, unknown>) => {
                values.set(name, value);
                sets.push({ name, value, options });
            },
        },
        sets,
    };
}

const vote = (overrides: Record<string, unknown> = {}) => ({ prediction, vote: 'yes', token: 'test-token', ...overrides });

test('GET returns zero-filled prediction counts without creating a voter cookie', async () => {
    const ctx = context();
    const response = await GET(ctx as never);
    const result = await response.json() as { counts: Record<string, { yes: number; no: number }>; mine: Record<string, string> };
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect(Object.keys(result.counts)).toHaveLength(9);
    expect(result.counts[prediction]).toEqual({ yes: 0, no: 0 });
    expect(result.mine).toEqual({});
    expect(ctx.sets).toHaveLength(0);
});

test('rejects invalid prediction IDs and votes, and requires a Turnstile token', async () => {
    expect((await POST(context(vote({ prediction: 'not-a-prediction' })) as never)).status).toBe(400);
    expect((await POST(context(vote({ vote: 'maybe' })) as never)).status).toBe(400);
    const missingToken = await POST(context(vote({ token: '' })) as never);
    expect(missingToken.status).toBe(403);
    expect(await missingToken.json()).toMatchObject({ error: 'turnstile_failed' });
    expect(verificationCalls).toBe(0);
    expect(database.sqlite.query('SELECT COUNT(*) AS n FROM prediction_votes').get()).toEqual({ n: 0 });
});

test('writes a guest vote using the shared switch-voter identity and returns updated counts', async () => {
    const ctx = context(vote());
    const response = await POST(ctx as never);
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect(await response.json()).toMatchObject({
        counts: { [prediction]: { yes: 1, no: 0 } },
        mine: { [prediction]: 'yes' },
    });
    const cookie = ctx.sets[0]!;
    expect(cookie.name).toBe('aat_switch_voter');
    expect(cookie.value).toMatch(/^[a-f0-9]{64}$/);
    expect(database.sqlite.query('SELECT voter_key FROM prediction_votes').get())
        .toEqual({ voter_key: `g:${await hashSwitchIdentity(cookie.value)}` });
    expect((await (await GET(context(undefined, { cookie: cookie.value }) as never)).json()).mine)
        .toEqual({ [prediction]: 'yes' });
    const undo = await POST(context(vote({ vote: null }), { cookie: cookie.value }) as never);
    expect(undo.status).toBe(200);
    expect(await undo.json()).toMatchObject({ counts: { [prediction]: { yes: 0, no: 0 } }, mine: {} });
    expect(database.sqlite.query('SELECT COUNT(*) AS n FROM prediction_votes').get()).toEqual({ n: 0 });
});

test('uses account voter keys for signed-in users', async () => {
    user = { id: 'github:42' };
    const ctx = context(vote(), { cookie: 'a'.repeat(64) });
    expect((await POST(ctx as never)).status).toBe(200);
    expect(database.sqlite.query('SELECT voter_key FROM prediction_votes').get()).toEqual({ voter_key: 'u:github:42' });
    expect(ctx.sets).toHaveLength(0);
});

test('rate limits the hashed IP before Turnstile and voter creation', async () => {
    allows = false;
    const ctx = context(vote());
    const response = await POST(ctx as never);
    expect(response.status).toBe(429);
    expect(response.headers.get('Retry-After')).toBe('60');
    expect(limitKeys).toEqual([await hashSwitchIdentity('192.0.2.1')]);
    expect(limitKeys[0]).not.toContain('192.0.2.1');
    expect(verificationCalls).toBe(0);
    expect(ctx.sets).toHaveLength(0);
});
