import { describe, expect, test } from 'bun:test';
import { checkUsernamePolicy } from '../content-policy';
import { getCatalogBrandTokens } from './catalog-brands';

describe('catalog brand reservations', () => {
    test('keeps former catalog brands reserved', () => {
        const brands = getCatalogBrandTokens();

        expect(brands.has('cursor')).toBe(true);
        expect(brands.has('anysphere')).toBe(true);
        expect(checkUsernamePolicy('cursor', brands)).toEqual({ ok: false, reason: 'impersonation' });
        expect(checkUsernamePolicy('anysphere', brands)).toEqual({ ok: false, reason: 'impersonation' });
    });
});
