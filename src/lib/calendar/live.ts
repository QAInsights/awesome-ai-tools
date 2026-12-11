import { anniversaryDay } from './data';

const DAY_MS = 24 * 60 * 60 * 1000;
const pad = (value: number) => String(value).padStart(2, '0');

function utcTimestamp(iso: string): number {
    const [year, month, day] = iso.split('-').map(Number);
    const date = new Date(0);
    date.setUTCFullYear(year!, month! - 1, day!);
    date.setUTCHours(0, 0, 0, 0);
    return date.getTime();
}

function isoParts(iso: string): [number, number, number] | null {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    if (!match) return null;
    return [Number(match[1]), Number(match[2]), Number(match[3])];
}

export function localIso(now: Date): string {
    return `${String(now.getFullYear()).padStart(4, '0')}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function daysBetween(fromIso: string, toIso: string): number {
    return Math.round((utcTimestamp(toIso) - utcTimestamp(fromIso)) / DAY_MS);
}

export type CountdownState = 'upcoming' | 'live' | 'past';

export function countdown(
    startIso: string,
    endIso: string | undefined,
    now: Date,
): { state: CountdownState; days: number; label: string } {
    const today = localIso(now);
    const end = endIso ?? startIso;
    if (today < startIso) {
        const days = daysBetween(today, startIso);
        return { state: 'upcoming', days, label: days === 1 ? 'Tomorrow' : `In ${days} days` };
    }
    if (today <= end) return { state: 'live', days: 0, label: 'Happening now' };
    return { state: 'past', days: 0, label: 'Ended' };
}

export function tickParts(targetIso: string, now: Date): { d: number; h: number; m: number; s: number } | null {
    const parts = isoParts(targetIso);
    if (!parts) return null;
    const target = new Date(parts[0], parts[1] - 1, parts[2]);
    const remaining = target.getTime() - now.getTime();
    if (remaining <= 0) return null;
    const seconds = Math.floor(remaining / 1000);
    return {
        d: Math.floor(seconds / 86400),
        h: Math.floor((seconds % 86400) / 3600),
        m: Math.floor((seconds % 3600) / 60),
        s: seconds % 60,
    };
}

export function yearProgress(
    year: number,
    now: Date,
): {
    state: 'before' | 'during' | 'after';
    dayOfYear: number;
    totalDays: number;
    percent: number;
    daysUntil: number;
} {
    const start = `${year}-01-01`;
    const end = `${year}-12-31`;
    const today = localIso(now);
    const totalDays = daysBetween(start, `${year + 1}-01-01`);
    if (today < start) {
        return { state: 'before', dayOfYear: 0, totalDays, percent: 0, daysUntil: daysBetween(today, start) };
    }
    if (today > end) return { state: 'after', dayOfYear: totalDays, totalDays, percent: 100, daysUntil: 0 };
    const dayOfYear = daysBetween(start, today) + 1;
    return {
        state: 'during',
        dayOfYear,
        totalDays,
        percent: Math.round((dayOfYear / totalDays) * 1000) / 10,
        daysUntil: 0,
    };
}

export function pickSurprise(
    events: { id: string; date: string | null; confidence: string; tier: string }[],
    year: number,
    excludeId: string | null,
    random: () => number = Math.random,
): { id: string; month: number; day: number } | null {
    const candidates = events.flatMap((event) => {
        if (event.confidence !== 'historical' || !event.date || !/^\d{4}-\d{2}-\d{2}$/.test(event.date)) return [];
        const month = Number(event.date.slice(5, 7));
        const day = anniversaryDay(event.date, year, month);
        return day === null ? [] : [{ id: event.id, month, day }];
    });
    if (!candidates.length) return null;
    const available = excludeId === null ? candidates : candidates.filter(({ id }) => id !== excludeId);
    const choices = available.length ? available : candidates;
    const sample = random();
    const index = Number.isFinite(sample)
        ? Math.min(choices.length - 1, Math.max(0, Math.floor(sample * choices.length)))
        : 0;
    return choices[index]!;
}

export function swipeDirection(dx: number, dy: number, ms: number): -1 | 0 | 1 {
    if (ms >= 700 || Math.abs(dx) <= 1.5 * Math.abs(dy)) return 0;
    if (dx <= -60) return 1;
    if (dx >= 60) return -1;
    return 0;
}
