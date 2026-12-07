import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { createAssetRedirectHandler } from './asset-redirects';

const redirect = createAssetRedirectHandler(readFileSync(new URL('../../../public/_redirects', import.meta.url), 'utf8'));

describe('Worker asset redirects', () => {
    test('uses exact comparison and tool aliases from the asset rules', () => {
        for (const [from, to] of [
            ['/compare/zed-vs-orca', '/compare/orca-vs-zed'],
            ['/tools/windsurf', '/tools/devin'],
        ]) {
            const response = redirect(`https://ai.dosa.dev${from}?a=1&a=2&x=%2f`);
            expect(response?.status).toBe(301);
            expect(response?.headers.get('Location')).toBe(`${to}?a=1&a=2&x=%2f`);
        }
    });

    test('leaves nonmatching paths alone', () => {
        for (const path of ['/', '/compare/orca-vs-zed', '/compare/zed-vs-orca/', '/compare/%7Aed-vs-orca']) {
            expect(redirect(`https://ai.dosa.dev${path}`)).toBeUndefined();
        }
    });

    test('uses the first valid rule and prefers the destination query when present', () => {
        const match = createAssetRedirectHandler(`
            # ignored
            /alias /ignored 200
            /alias /target?source=rule#section 307
            /alias /other 301
        `);
        const response = match('https://ai.dosa.dev/alias?source=request');
        expect(response?.status).toBe(307);
        expect(response?.headers.get('Location')).toBe('/target?source=rule#section');
        expect(createAssetRedirectHandler('')('https://ai.dosa.dev/alias')).toBeUndefined();
    });
});
