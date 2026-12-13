export type Task = { text: string; done: boolean };
export type Entry = { note: string; tasks: Task[] };
export const notesPrefix = 'cal-tabletop-notes-v1:';
type BrowserStorage = Pick<Storage, 'length' | 'key' | 'getItem' | 'setItem' | 'removeItem'>;

export function createSheetMemory(
    storage: () => Pick<BrowserStorage, 'getItem' | 'setItem'>,
    year: number,
    dates: readonly string[],
) {
    const key = `cal-tabletop-sheet-v1:${year}`;
    return {
        read(): number | undefined {
            try {
                const saved = storage().getItem(key);
                if (saved === 'cover') return 0;
                const index = saved === null ? -1 : dates.indexOf(saved);
                if (index >= 0) return index + 1;
            } catch {
                // Keep the default sheet when storage is unavailable.
            }
        },
        save(page: number) {
            const value = page === 0 ? 'cover' : dates[page - 1];
            if (value === undefined) return;
            try {
                storage().setItem(key, value);
            } catch {
                // The selected sheet still changes for this visit.
            }
        },
    };
}

function dateFor(key: string | null) {
    if (!key?.startsWith(notesPrefix)) return;
    const iso = key.slice(notesPrefix.length);
    if (/^\d{4}-\d\d-\d\d$/.test(iso)) return iso;
}

export function readNote(raw: string | null): Entry | undefined {
    if (!raw) return;
    try {
        const value = JSON.parse(raw);
        if (typeof value?.note !== 'string' || !Array.isArray(value.tasks)) return;
        const tasks = value.tasks.filter((t: Task) => typeof t?.text === 'string' && typeof t.done === 'boolean');
        if (value.note.trim() || tasks.length) return { note: value.note, tasks };
    } catch {
        // A damaged storage entry should not prevent the calendar from opening.
    }
}

// One key per date: writing a note must never replace other tabs' dates.
export function createNotebook(storage: () => BrowserStorage) {
    const entries = new Map<string, { entry: Entry | undefined; saved: boolean }>();
    let available = true;

    function storedDates() {
        const store = storage();
        const dates: string[] = [];
        for (let i = 0; i < store.length; i++) {
            const iso = dateFor(store.key(i));
            if (iso) dates.push(iso);
        }
        return dates;
    }

    function refresh(iso: string) {
        const current = entries.get(iso);
        if (current && !current.saved) return false;
        const entry = readNote(storage().getItem(notesPrefix + iso));
        if (JSON.stringify(entry) === JSON.stringify(current?.entry)) return false;
        if (entry) entries.set(iso, { entry, saved: true });
        else entries.delete(iso);
        return true;
    }

    try {
        storedDates().forEach(refresh);
    } catch {
        available = false;
    }

    function save(iso: string, entry: Entry) {
        const keep = entry.note.trim() || entry.tasks.length;
        try {
            if (keep) storage().setItem(notesPrefix + iso, JSON.stringify(entry));
            else storage().removeItem(notesPrefix + iso);
            if (keep) entries.set(iso, { entry, saved: true });
            else entries.delete(iso);
            available = true;
            return true;
        } catch {
            entries.set(iso, { entry: keep ? entry : undefined, saved: false });
            return false;
        }
    }

    return {
        has: (iso: string) => !!entries.get(iso)?.entry,
        any: () => Array.from(entries.values()).some(value => value.entry),
        saved: (iso: string) => entries.get(iso)?.saved ?? available,
        get: (iso: string): Entry => entries.get(iso)?.entry ?? { note: '', tasks: [] },
        save,
        clearAll() {
            entries.clear();
            try {
                for (const iso of storedDates()) storage().removeItem(notesPrefix + iso);
                available = true;
                return true;
            } catch {
                available = false;
                return false;
            }
        },
        sync(key: string | null, active: string) {
            try {
                if (key === null) {
                    let changed = false;
                    for (const iso of entries.keys()) if (refresh(iso) && iso === active) changed = true;
                    return changed;
                }
                const iso = dateFor(key);
                return !!iso && refresh(iso) && iso === active;
            } catch {
                available = false;
                return false;
            }
        },
    };
}
