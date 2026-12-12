import { describe, expect, test } from 'bun:test';
import { createNotebook, notesKey, readNotes } from './tabletop-storage';

function browser() {
    const data = new Map([['cal-tabletop-sound', 'on']]);
    const storage = () => ({
        getItem: (key: string) => data.get(key) ?? null,
        setItem: (key: string, value: string) => data.set(key, value),
        removeItem: (key: string) => data.delete(key),
    });
    return { data, open: () => createNotebook(storage) };
}

describe('Table top notes', () => {
    const first = '2027-01-06';
    const second = '2027-01-07';
    const note = { note: 'Review CES highlights', tasks: [] };
    const list = { note: '', tasks: [{ text: 'Register', done: false }] };

    test('persists independent notes and task completion across reloads', () => {
        const { open } = browser();
        const book = open();
        book.save(first, note);
        book.save(second, list);
        const reloaded = open();
        expect(reloaded.get(first)).toEqual(note);
        expect(reloaded.get(second)).toEqual(list);
        const updated = reloaded.get(second);
        updated.tasks[0]!.done = true;
        reloaded.save(second, updated);
        expect(open().get(second).tasks[0]!.done).toBe(true);
    });

    test('empty days lose their markers; clearing all preserves unrelated site settings', () => {
        const { data, open } = browser();
        const book = open();
        book.save(first, note);
        book.save(second, list);
        book.save(first, { note: '  ', tasks: [] });
        expect(open().has(first)).toBe(false);
        expect(open().get(second)).toEqual(list);
        book.clearAll();
        expect(open().any()).toBe(false);
        expect(data.has(notesKey)).toBe(false);
        expect(data.get('cal-tabletop-sound')).toBe('on');
    });

    test('blocked storage and failed writes still allow in-memory edits', () => {
        const blocked = createNotebook(() => { throw new Error('blocked'); });
        expect(blocked.saved()).toBe(false);
        blocked.save(first, note);
        expect(blocked.get(first)).toEqual(note);
        blocked.clearAll();
        expect(blocked.any()).toBe(false);
        const full = createNotebook(() => ({
            getItem: () => null,
            removeItem: () => {},
            setItem: () => { throw new Error('quota'); },
        }));
        full.save(first, note);
        expect(full.saved()).toBe(false);
        expect(full.has(first)).toBe(true);
    });

    test('ignores invalid stored shapes without breaking valid dates', () => {
        expect(readNotes('{')).toEqual({});
        expect(readNotes(JSON.stringify({ [first]: note, [second]: { note: 5 }, invalid: list }))).toEqual({ [first]: note });
        expect(readNotes(JSON.stringify({ [first]: { note: '', tasks: [null, { text: 12 }] } }))).toEqual({});
    });

    test('another tab can clear notes without invalidating unchanged task controls', () => {
        const { open } = browser();
        const book = open();
        book.save(first, list);
        const active = book.get(first);
        expect(book.sync(JSON.stringify({ [first]: list, [second]: note }), first)).toBe(false);
        expect(book.get(first)).toBe(active);
        expect(book.get(second)).toEqual(note);
        expect(book.sync(null, first)).toBe(true);
        expect(book.any()).toBe(false);
    });
});
