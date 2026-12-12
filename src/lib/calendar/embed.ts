import type { CalendarEvent } from './data';
import { countdown, tickParts } from './live';

export const EMBED_WIDTH = 360;
export const EMBED_HEIGHT = 150;

export type EmbedTheme = 'auto' | 'light' | 'dark';

function pad(value: number): string {
    return String(value).padStart(2, '0');
}

export function pickNextIndex(items: { start: string; end: string }[], now: Date): number {
    return items.findIndex(({ start, end }) => countdown(start, end, now).state !== 'past');
}

export function countdownTickerText(start: string, end: string, now: Date): string {
    const state = countdown(start, end, now);
    if (state.state === 'live') return 'Happening now';
    if (state.state === 'past') return 'Ended';
    const parts = tickParts(start, now);
    return parts
        ? `${parts.d}d ${pad(parts.h)}h ${pad(parts.m)}m ${pad(parts.s)}s`
        : state.label;
}

function escapeHtmlAttribute(value: string): string {
    return value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function escapeMarkdownLabel(value: string): string {
    return value.replaceAll('\\', '\\\\').replaceAll('[', '\\[').replaceAll(']', '\\]');
}

export function embedIframeSnippet(options: {
    event: Pick<CalendarEvent, 'id' | 'title'>;
    theme: EmbedTheme;
    next: boolean;
}): string {
    const path = options.next ? 'next' : encodeURIComponent(options.event.id);
    const query = options.theme === 'auto' ? '' : `?theme=${options.theme}`;
    const title = options.next ? 'the next 2027 event' : options.event.title;
    return `<iframe src="https://ai.dosa.dev/calendar/embed/${path}${query}" width="${EMBED_WIDTH}" height="${EMBED_HEIGHT}" style="border:0;border-radius:16px" title="Countdown to ${escapeHtmlAttribute(title)}" loading="lazy"></iframe>`;
}

export function embedMarkdownSnippet(
    event: Pick<CalendarEvent, 'id' | 'title'>,
    { next = false }: { next?: boolean } = {},
): string {
    if (next) {
        return `[![Next 2027 AI event countdown](https://ai.dosa.dev/calendar/2027/countdown.svg)](https://ai.dosa.dev/calendar/2027)`;
    }
    const title = escapeMarkdownLabel(event.title);
    const path = `https://ai.dosa.dev/calendar/2027/events/${encodeURIComponent(event.id)}`;
    return `[![${title} countdown](${path}/countdown.svg)](${path})`;
}

function updateTicker(item: HTMLElement, now: Date): void {
    const start = item.dataset.start;
    const end = item.dataset.end;
    const ticker = item.querySelector<HTMLElement>('[data-countdown-label]');
    if (!start || !end || !ticker) return;
    ticker.textContent = countdownTickerText(start, end, now);
}

export function initCountdownEmbed(root: HTMLElement): () => void {
    const theme = new URLSearchParams(window.location.search).get('theme');
    const colorScheme = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
    if (colorScheme) colorScheme.content = theme === 'light' || theme === 'dark' ? theme : 'light dark';

    const next = root.hasAttribute('data-countdown-next');
    const items = Array.from(root.querySelectorAll<HTMLElement>('[data-countdown-item]'));
    const empty = root.querySelector<HTMLElement>('[data-countdown-empty]');
    const update = (): void => {
        const now = new Date();
        if (next) {
            const index = pickNextIndex(items.map((item) => ({
                start: item.dataset.start ?? '',
                end: item.dataset.end ?? '',
            })), now);
            items.forEach((item, itemIndex) => {
                item.hidden = itemIndex !== index;
            });
            if (empty) empty.hidden = index !== -1;
            if (index !== -1) updateTicker(items[index]!, now);
            return;
        }
        for (const item of items) updateTicker(item, now);
    };

    let interval: number | undefined;
    const stop = (): void => {
        if (interval === undefined) return;
        window.clearInterval(interval);
        interval = undefined;
    };
    const start = (): void => {
        if (interval !== undefined || document.hidden) return;
        interval = window.setInterval(update, 1000);
    };
    const visibilityChanged = (): void => {
        if (document.hidden) stop();
        else {
            update();
            start();
        }
    };

    update();
    start();
    document.addEventListener('visibilitychange', visibilityChanged);
    return () => {
        stop();
        document.removeEventListener('visibilitychange', visibilityChanged);
    };
}
