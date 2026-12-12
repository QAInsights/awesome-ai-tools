export type Task = { text: string; done: boolean };
export type Entry = { note: string; tasks: Task[] };
export const notesKey = 'cal-tabletop-notes-v1';

export function readNotes(raw: string | null): Record<string, Entry> {
    const entries: Record<string, Entry> = {};
    if (!raw) return entries;
    try {
        const data = JSON.parse(raw);
        for (const iso of Object.keys(data)) {
            const value = data[iso];
            if (!/^\d{4}-\d\d-\d\d$/.test(iso) || typeof value?.note !== 'string' || !Array.isArray(value.tasks))
                continue;
            const tasks = value.tasks.filter((t: Task) => typeof t?.text === 'string' && typeof t.done === 'boolean');
            if (value.note.trim() || tasks.length) entries[iso] = { note: value.note, tasks };
        }
    } catch {
        // A damaged storage entry should not prevent the calendar from opening.
    }
    return entries;
}

export function createNotebook(storage: () => Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>) {
    let entries: Record<string, Entry> = {};
    let saved = true;
    try {
        entries = readNotes(storage().getItem(notesKey));
    } catch {
        saved = false;
    }

    function persist() {
        try {
            if (Object.keys(entries).length) storage().setItem(notesKey, JSON.stringify(entries));
            else storage().removeItem(notesKey);
            saved = true;
        } catch {
            saved = false;
        }
    }

    return {
        has: (iso: string) => !!entries[iso],
        any: () => Object.keys(entries).length > 0,
        saved: () => saved,
        get: (iso: string): Entry => entries[iso] ?? { note: '', tasks: [] },
        save(iso: string, entry: Entry) {
            if (entry.note.trim() || entry.tasks.length) entries[iso] = entry;
            else delete entries[iso];
            persist();
        },
        clearAll() {
            entries = {};
            persist();
        },
        sync(raw: string | null, active: string) {
            const next = readNotes(raw);
            // Keep the editor's task references when another tab edits an unrelated day.
            const changed = JSON.stringify(entries[active]) !== JSON.stringify(next[active]);
            if (!changed && entries[active]) next[active] = entries[active];
            entries = next;
            saved = true;
            return changed;
        },
    };
}
