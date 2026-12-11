import { describe, expect, test } from 'bun:test';
import { nextColorScheme, type ColorScheme } from './theme';

describe('nextColorScheme', () => {
    test('toggles from the system default', () => {
        expect(nextColorScheme(null, false)).toBe('dark');
        expect(nextColorScheme(null, true)).toBe('light');
    });

    test('toggles stored overrides against the rendered scheme', () => {
        const cases: { stored: ColorScheme; systemDark: boolean; expected: ColorScheme | null }[] = [
            { stored: 'light', systemDark: false, expected: 'dark' },
            { stored: 'light', systemDark: true, expected: null },
            { stored: 'dark', systemDark: false, expected: null },
            { stored: 'dark', systemDark: true, expected: 'light' },
        ];

        for (const { stored, systemDark, expected } of cases) {
            expect(nextColorScheme(stored, systemDark)).toBe(expected);
        }
    });

    test('keeps an override when the system changes, then returns to system', () => {
        let stored: ColorScheme | null = null;
        let systemDark = false;
        stored = nextColorScheme(stored, false);
        expect(stored).toBe('dark');

        systemDark = true;
        expect(stored).toBe('dark');
        expect(stored ?? (systemDark ? 'dark' : 'light')).toBe('dark');
        systemDark = false;
        expect(stored).toBe('dark');
        expect(stored ?? (systemDark ? 'dark' : 'light')).toBe('dark');

        stored = nextColorScheme(stored, systemDark);
        expect(stored).toBeNull();
        expect(stored ?? (systemDark ? 'dark' : 'light')).toBe('light');
    });
});
