import { describe, expect, test } from 'bun:test';
import { createCatalogLoader } from './home-catalog.js';

describe('homepage catalog', () => {
    test('loads on demand and shares the in-flight and resolved catalog', async () => {
        const tools = [{ name: 'First' }, { name: 'Second' }];
        let requests = 0;
        const load = createCatalogLoader(async () => {
            requests++;
            return Response.json(tools);
        });
        expect(requests).toBe(0);
        const pending = load();
        expect(load()).toBe(pending);
        expect(await pending).toEqual(tools);
        expect(await load()).toEqual(tools);
        expect(requests).toBe(1);
    });

    test('retries a failed or malformed response and accepts an empty catalog', async () => {
        const responses = [new Response(null, { status: 503 }), Response.json({}), Response.json([])];
        const load = createCatalogLoader(async () => responses.shift());
        await expect(load()).rejects.toThrow('Unable to load the tool catalog');
        await expect(load()).rejects.toThrow('Invalid tool catalog');
        expect(await load()).toEqual([]);
    });
});
