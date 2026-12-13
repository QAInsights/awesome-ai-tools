import { describe, expect, test } from 'bun:test';
import { createNotebook, createSheetMemory, notesPrefix, readNote } from './tabletop-storage';

function browser() {
    const data = new Map([['cal-tabletop-sound', 'on']]);
    const storage = () => ({
        length: data.size,
        key: (i: number) => Array.from(data.keys())[i] ?? null,
        getItem: (key: string) => data.get(key) ?? null,
        setItem: (key: string, value: string) => data.set(key, value),
        removeItem: (key: string) => data.delete(key),
    });
    return { data, storage, open: () => createNotebook(storage) };
}

describe('Tabletop sheet memory', () => {
    const dates = ['2027-01-01', '2027-01-02'];

    test('restores the selected date and explicit Cover independently per year', () => {
        const { storage } = browser();
        const open = () => createSheetMemory(storage, 2027, dates);
        const nextYear = createSheetMemory(storage, 2028, ['2028-01-01']);
        expect(open().read()).toBeUndefined();
        open().save(2);
        expect(open().read()).toBe(2);
        expect(nextYear.read()).toBeUndefined();
        nextYear.save(1);
        open().save(0);
        expect(open().read()).toBe(0);
        expect(nextYear.read()).toBe(1);
    });

    test('ignores invalid, foreign, or unavailable dates and out-of-range pages', () => {
        const { data, storage } = browser();
        const sheet = createSheetMemory(storage, 2027, dates);
        for (const value of ['2', '2028-01-01', '2027-02-30', '2027-01-03']) {
            data.set('cal-tabletop-sheet-v1:2027', value);
            expect(sheet.read()).toBeUndefined();
        }
        sheet.save(1);
        sheet.save(3);
        expect(sheet.read()).toBe(1);
        expect(createSheetMemory(storage, 2027, []).read()).toBeUndefined();
    });

    test('falls back when storage is blocked and tolerates failed writes', () => {
        const blocked = createSheetMemory(() => { throw new Error('blocked'); }, 2027, dates);
        expect(blocked.read()).toBeUndefined();
        expect(() => blocked.save(0)).not.toThrow();
        const full = createSheetMemory(() => ({
            getItem: () => dates[0]!,
            setItem: () => { throw new Error('quota'); },
        }), 2027, dates);
        expect(() => full.save(2)).not.toThrow();
        expect(full.read()).toBe(1);
    });
});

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
        expect(data.size).toBe(1);
        expect(data.get('cal-tabletop-sound')).toBe('on');
    });

    test('blocked storage and failed writes still allow in-memory edits', () => {
        const blocked = createNotebook(() => { throw new Error('blocked'); });
        expect(blocked.saved(first)).toBe(false);
        blocked.save(first, note);
        expect(blocked.get(first)).toEqual(note);
        blocked.clearAll();
        expect(blocked.any()).toBe(false);
        const full = createNotebook(() => ({
            length: 0,
            key: () => null,
            getItem: () => null,
            removeItem: () => {},
            setItem: () => { throw new Error('quota'); },
        }));
        full.save(first, note);
        expect(full.saved(first)).toBe(false);
        expect(full.has(first)).toBe(true);
    });

    test('failed writes and their warning survive sync until the same date saves', () => {
        const { storage, open, data } = browser();
        const other = open();
        let full = true;
        const book = createNotebook(() => ({
            ...storage(),
            setItem(key, value) {
                if (full) throw new Error('quota');
                data.set(key, value);
            },
        }));
        book.save(first, note);
        other.save(second, list);
        expect(book.sync(notesPrefix + second, first)).toBe(false);
        expect(book.get(second)).toEqual(list);
        other.save(first, list);
        expect(book.sync(notesPrefix + first, first)).toBe(false);
        data.clear();
        expect(book.sync(null, first)).toBe(false);
        expect(book.has(second)).toBe(false);
        full = false;
        book.save(second, list);
        expect(book.get(first)).toEqual(note);
        expect(book.saved(first)).toBe(false);
        book.save(first, note);
        expect(book.saved(first)).toBe(true);
        expect(open().get(first)).toEqual(note);
    });

    test('ignores invalid stored shapes without breaking valid dates', () => {
        const { data, open } = browser();
        data.set(notesPrefix + first, JSON.stringify(note));
        data.set(notesPrefix + second, JSON.stringify({ note: 5 }));
        data.set(notesPrefix + 'invalid', JSON.stringify(list));
        expect(open().get(first)).toEqual(note);
        expect(open().has(second)).toBe(false);
        expect(open().has('invalid')).toBe(false);
        expect(readNote('{')).toBeUndefined();
        expect(readNote(JSON.stringify({ note: '', tasks: [null, { text: 12 }] }))).toBeUndefined();
    });

    test('saves in stale tabs cannot overwrite or resurrect other days', () => {
        const { open } = browser();
        const a = open();
        const b = open();
        a.save(first, note);
        b.save(second, list);
        expect(open().get(first)).toEqual(note);
        expect(open().get(second)).toEqual(list);
        const stale = open();
        a.clearAll();
        stale.save(second, note);
        expect(open().has(first)).toBe(false);
        expect(open().get(second)).toEqual(note);
    });

    test('another tab can clear notes without invalidating unchanged task controls', () => {
        const { open } = browser();
        const book = open();
        book.save(first, list);
        const active = book.get(first);
        const other = open();
        other.save(second, note);
        expect(book.sync(notesPrefix + second, first)).toBe(false);
        expect(book.get(first)).toBe(active);
        expect(book.get(second)).toEqual(note);
        other.clearAll();
        expect(book.sync(notesPrefix + first, first)).toBe(true);
        expect(book.sync(notesPrefix + second, first)).toBe(false);
        expect(book.any()).toBe(false);
    });
});
