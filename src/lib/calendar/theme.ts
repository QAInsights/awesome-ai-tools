export type ColorScheme = 'light' | 'dark';

const STORAGE_KEY = 'cal-color-scheme';

function parseColorScheme(value: string | null): ColorScheme | null {
    return value === 'light' || value === 'dark' ? value : null;
}

export function nextColorScheme(stored: ColorScheme | null, systemDark: boolean): ColorScheme | null {
    const system: ColorScheme = systemDark ? 'dark' : 'light';
    const current = stored ?? system;
    const target = current === 'dark' ? 'light' : 'dark';
    return target === system ? null : target;
}

export function initThemeToggle(root: HTMLElement): void {
    const button = root.querySelector<HTMLButtonElement>('[data-theme-toggle]');
    const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
    if (!button || !meta || button.dataset.themeInitialized === 'true') return;
    button.dataset.themeInitialized = 'true';

    const systemPreference = window.matchMedia('(prefers-color-scheme: dark)');
    const storedScheme = (): ColorScheme | null => {
        try {
            return parseColorScheme(window.localStorage.getItem(STORAGE_KEY));
        } catch {
            return null;
        }
    };

    button.addEventListener('click', () => {
        const current = storedScheme() ?? parseColorScheme(meta.content);
        const next = nextColorScheme(current, systemPreference.matches);
        meta.content = next ?? 'light dark';
        try {
            if (next) window.localStorage.setItem(STORAGE_KEY, next);
            else window.localStorage.removeItem(STORAGE_KEY);
        } catch {}
    });

    window.addEventListener('storage', (event) => {
        if (event.key !== STORAGE_KEY && event.key !== null) return;
        meta.content = parseColorScheme(event.key === null ? null : event.newValue) ?? 'light dark';
    });
}
