import { beforeEach, describe, expect, mock, test } from 'bun:test';
import { getToolBySlug } from '../../../src/lib/tools';
import type { OwnedStack, StackItem } from '../../../src/lib/server/stacks-repository';

let activeUser: { id: string } | null;
let username: string | null;
let ownedStack: OwnedStack | null;
let appendStatus: 'added' | 'exists' | 'limit' | 'not_found';
let appendedItem: StackItem;
let replacedItems: StackItem[];
let appendItemCalls: number;
let replaceItemsCalls: number;
let limiterAllows: boolean;
let limiterKeys: string[];
const db = {};
const fakeLimiter = {
    limit: async ({ key }: { key: string }) => {
        limiterKeys.push(key);
        return { success: limiterAllows };
    },
};

const initialStack = (): OwnedStack => ({
    id: 'stack-1',
    userId: 'github:user-1',
    slug: 'my-stack',
    title: 'My stack',
    description: null,
    isPublic: false,
    createdAt: 1,
    updatedAt: 2,
    itemCount: 0,
    enabledItemCount: 0,
    items: [],
});

mock.module('../../../src/lib/server/route-auth', () => ({
    getCookieSessionUser: async () => activeUser,
}));
mock.module('../../../src/lib/server/runtime-env', () => ({
    requireDatabase: () => db,
    getStackWriteLimiter: () => fakeLimiter,
    getUsernameWriteLimiter: () => fakeLimiter,
}));
mock.module('../../../src/lib/server/username-repository', () => ({
    getUsername: async () => username,
}));
mock.module('../../../src/lib/server/stacks-repository', () => ({
    getOwnedStack: async (_database: unknown, userId: string, id: string) =>
        ownedStack && ownedStack.userId === userId && ownedStack.id === id
            ? structuredClone(ownedStack)
            : null,
    replaceItems: async (_database: unknown, _userId: string, _id: string, items: StackItem[]) => {
        replaceItemsCalls += 1;
        replacedItems = items;
        ownedStack = {
            ...initialStack(),
            items,
            itemCount: items.length,
            enabledItemCount: items.filter(item => item.enabled).length,
        };
    },
    appendItem: async (
        _database: unknown,
        _userId: string,
        _id: string,
        input: { slug: string; purpose: string; usageNotes?: string | null },
    ) => {
        appendItemCalls += 1;
        appendedItem = {
            slug: input.slug,
            position: 0,
            purpose: input.purpose,
            usageNotes: input.usageNotes ?? null,
            enabled: true,
        };
        return { status: appendStatus, item: appendedItem };
    },
}));

const { PUT, POST } = await import(`../../../src/pages/api/stacks/[id]/items.ts?test=${Date.now()}`);

mock.restore();

beforeEach(() => {
    activeUser = { id: 'github:user-1' };
    username = 'test-user';
    ownedStack = initialStack();
    appendStatus = 'added';
    appendItemCalls = 0;
    replaceItemsCalls = 0;
    limiterAllows = true;
    limiterKeys = [];
    appendedItem = {
        slug: 'cursor',
        position: 0,
        purpose: 'AI IDEs',
        usageNotes: null,
        enabled: true,
    };
    replacedItems = [];
});

function context(method: string, body?: string, origin = 'https://ai.dosa.dev', id = 'stack-1') {
    const init: RequestInit = {
        method,
        headers: { Origin: origin, 'Content-Type': 'application/json' },
    };
    if (body !== undefined) init.body = body;
    return {
        request: new Request(`https://ai.dosa.dev/api/stacks/${id}/items`, init),
        cookies: { get: () => undefined },
        params: { id },
    } as never;
}

describe('PUT /api/stacks/[id]/items', () => {
    test('rejects cross-origin requests, requires a session, and hides another owner stack', async () => {
        limiterAllows = false;
        expect((await PUT(context('PUT', '{"items":[]}', 'https://example.com'))).status).toBe(403);

        activeUser = null;
        expect((await PUT(context('PUT', '{"items":[]}'))).status).toBe(401);
        expect(limiterKeys).toEqual([]);

        activeUser = { id: 'github:other-user' };
        limiterAllows = true;
        expect((await PUT(context('PUT', '{"items":[]}'))).status).toBe(404);
    });

    test('rejects malformed, wrong-shaped, unknown, duplicate and over-length items', async () => {
        const bodies = [
            '{',
            '{"items":{}}',
            '{"items":[{"slug":"unknown-tool","purpose":"Test"}]}',
            '{"items":[{"slug":"grok-build","purpose":"One"},{"slug":"grok-build","purpose":"Two"}]}',
            `{"items":[{"slug":"grok-build","purpose":"${'x'.repeat(61)}"}]}`,
            `{"items":[{"slug":"grok-build","purpose":"Purpose","usageNotes":"${'x'.repeat(501)}"}]}`,
        ];

        for (const body of bodies) {
            expect((await PUT(context('PUT', body))).status).toBe(400);
        }
    });

    test('replaces the ordered list and returns the owner stack with its public URL', async () => {
        const response = await PUT(context(
            'PUT',
            '{"items":[{"slug":"grok-build","purpose":"Code editing"},{"slug":"zed","purpose":"Review","enabled":false}]}',
        ));

        expect(response.status).toBe(200);
        expect(response.headers.get('Cache-Control')).toBe('private, no-store');
        expect(replacedItems).toEqual([
            { slug: 'grok-build', purpose: 'Code editing', usageNotes: null, enabled: true, position: 0 },
            { slug: 'zed', purpose: 'Review', usageNotes: null, enabled: false, position: 1 },
        ]);
        expect(await response.json()).toEqual({
            stack: {
                ...initialStack(),
                items: replacedItems,
                itemCount: 2,
                enabledItemCount: 1,
                publicUrl: '/u/test-user/my-stack',
            },
            username: 'test-user',
        });
    });

    test('rate limits item-list replacement before repository writes', async () => {
        limiterAllows = false;
        const response = await PUT(context('PUT', '{"items":[]}'));

        expect(response.status).toBe(429);
        expect(replaceItemsCalls).toBe(0);
        expect(limiterKeys).toEqual(['github:user-1']);
    });

    test('rejects offensive purposes on public stacks but permits the same private edit', async () => {
        const body = '{"items":[{"slug":"grok-build","purpose":"sh1t purpose"}]}';
        ownedStack = { ...initialStack(), isPublic: true };
        const publicResponse = await PUT(context('PUT', body));

        expect(publicResponse.status).toBe(422);
        expect(await publicResponse.json()).toEqual({
            error: "The purpose for grok-build isn't allowed on public stacks.",
        });
        expect(replaceItemsCalls).toBe(0);

        ownedStack = initialStack();
        const privateResponse = await PUT(context('PUT', body));
        expect(privateResponse.status).toBe(200);
        expect(replaceItemsCalls).toBe(1);
    });
});

describe('POST /api/stacks/[id]/items', () => {
    test('rejects cross-origin requests, requires a session, and hides another owner stack', async () => {
        expect((await POST(context('POST', '{"slug":"grok-build"}', 'https://example.com'))).status).toBe(403);

        activeUser = null;
        expect((await POST(context('POST', '{"slug":"grok-build"}'))).status).toBe(401);

        activeUser = { id: 'github:other-user' };
        expect((await POST(context('POST', '{"slug":"grok-build"}'))).status).toBe(404);
    });

    test('rejects malformed bodies, unknown slugs, wrong types and over-length text', async () => {
        const bodies = [
            '{',
            '{}',
            '{"slug":"unknown-tool"}',
            '{"slug":"grok-build","purpose":4}',
            `{"slug":"grok-build","purpose":"${'x'.repeat(61)}"}`,
            `{"slug":"grok-build","purpose":"Good","usageNotes":"${'x'.repeat(501)}"}`,
        ];

        for (const body of bodies) {
            expect((await POST(context('POST', body))).status).toBe(400);
        }
    });

    test('appends an item with the catalog category as its default purpose', async () => {
        const response = await POST(context('POST', '{"slug":"grok-build"}'));
        const tool = getToolBySlug('grok-build');

        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({
            status: 'added',
            item: {
                slug: 'grok-build',
                position: 0,
                purpose: tool?.categoryShort,
                usageNotes: null,
                enabled: true,
            },
            publicUrl: '/u/test-user/my-stack',
        });
    });

    test('rate limits item append before repository writes', async () => {
        limiterAllows = false;
        const response = await POST(context('POST', '{'));

        expect(response.status).toBe(429);
        expect(appendItemCalls).toBe(0);
        expect(limiterKeys).toEqual(['github:user-1']);
    });

    test('rejects offensive usage notes on public stacks without appending', async () => {
        ownedStack = { ...initialStack(), isPublic: true };
        const response = await POST(context(
            'POST',
            '{"slug":"grok-build","purpose":"Code editing","usageNotes":"sh1t notes"}',
        ));

        expect(response.status).toBe(422);
        expect(await response.json()).toEqual({
            error: "The usage notes for grok-build aren't allowed on public stacks.",
        });
        expect(appendItemCalls).toBe(0);
    });

    test('returns a conflict when the item already exists or the stack is full', async () => {
        appendStatus = 'exists';
        const existsResponse = await POST(context('POST', '{"slug":"grok-build"}'));
        expect(existsResponse.status).toBe(409);
        expect(await existsResponse.json()).toEqual({ error: 'item_exists' });

        appendStatus = 'limit';
        const limitResponse = await POST(context('POST', '{"slug":"grok-build"}'));
        expect(limitResponse.status).toBe(409);
        expect(await limitResponse.json()).toEqual({ error: 'item_limit' });
    });
});
