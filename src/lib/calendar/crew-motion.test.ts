import { describe, expect, test } from 'bun:test';
import { initCrewMotion } from './crew-motion';

const STORAGE_KEY = 'cal-crew-motion';

type StorageStub = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function withWindow(storage: StorageStub): () => void {
    const previous = Object.getOwnPropertyDescriptor(globalThis, 'window');
    Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: { localStorage: storage },
    });
    return () => {
        if (previous) Object.defineProperty(globalThis, 'window', previous);
        else Reflect.deleteProperty(globalThis, 'window');
    };
}

function makeFixture() {
    const buttonAttributes = new Map<string, string>();
    const wallAttributes = new Set<string>();
    let click: (() => void) | undefined;
    const button = {
        dataset: {} as DOMStringMap,
        hidden: true,
        textContent: '',
        setAttribute: (name: string, value: string) => buttonAttributes.set(name, value),
        addEventListener: (type: string, handler: () => void) => {
            if (type === 'click') click = handler;
        },
    } as unknown as HTMLButtonElement;
    const wall = {
        hasAttribute: (name: string) => wallAttributes.has(name),
        setAttribute: (name: string) => wallAttributes.add(name),
        removeAttribute: (name: string) => wallAttributes.delete(name),
    } as unknown as HTMLElement;
    const root = {
        querySelector: (selector: string) => selector === '[data-crew-motion]' ? button
            : selector === '[data-crew-wall]' ? wall
                : null,
    } as unknown as HTMLElement;
    return {
        button,
        wall,
        root,
        click: () => click?.(),
        buttonLabel: () => buttonAttributes.get('aria-label'),
    };
}

function makeStorage(initial?: string): StorageStub & { values: Map<string, string> } {
    const values = new Map<string, string>();
    if (initial !== undefined) values.set(STORAGE_KEY, initial);
    return {
        values,
        getItem: (key) => values.get(key) ?? null,
        setItem: (key, value) => { values.set(key, value); },
        removeItem: (key) => { values.delete(key); },
    };
}

describe('crew wall motion toggle', () => {
    test('toggles the paused attribute and action label', () => {
        const restore = withWindow(makeStorage());
        try {
            const fixture = makeFixture();
            initCrewMotion(fixture.root);
            expect(fixture.button.hidden).toBe(false);
            expect(fixture.button.textContent).toBe('Pause');
            expect(fixture.buttonLabel()).toBe('Pause mascot motion');

            fixture.click();
            expect(fixture.wall.hasAttribute('data-crew-paused')).toBe(true);
            expect(fixture.button.textContent).toBe('Play');
            expect(fixture.buttonLabel()).toBe('Play mascot motion');

            fixture.click();
            expect(fixture.wall.hasAttribute('data-crew-paused')).toBe(false);
            expect(fixture.button.textContent).toBe('Pause');
            expect(fixture.buttonLabel()).toBe('Pause mascot motion');
        } finally {
            restore();
        }
    });

    test('restores a saved pause and persists or removes it on toggles', () => {
        const storage = makeStorage('paused');
        const restore = withWindow(storage);
        try {
            const fixture = makeFixture();
            initCrewMotion(fixture.root);
            expect(fixture.wall.hasAttribute('data-crew-paused')).toBe(true);
            expect(fixture.button.textContent).toBe('Play');

            fixture.click();
            expect(storage.values.has(STORAGE_KEY)).toBe(false);
            expect(fixture.wall.hasAttribute('data-crew-paused')).toBe(false);
            fixture.click();
            expect(storage.values.get(STORAGE_KEY)).toBe('paused');
            expect(fixture.wall.hasAttribute('data-crew-paused')).toBe(true);
        } finally {
            restore();
        }
    });

    test('does not throw when storage access fails', () => {
        const restore = withWindow({
            getItem: () => { throw new Error('storage unavailable'); },
            setItem: () => { throw new Error('storage unavailable'); },
            removeItem: () => { throw new Error('storage unavailable'); },
        });
        try {
            const fixture = makeFixture();
            expect(() => initCrewMotion(fixture.root)).not.toThrow();
            expect(() => fixture.click()).not.toThrow();
            expect(() => fixture.click()).not.toThrow();
        } finally {
            restore();
        }
    });
});
