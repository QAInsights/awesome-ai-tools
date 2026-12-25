/**
 * Fresh drops: the catalog's daily additions, grouped for /new pages.
 *
 * Dates come from `addedAt` on each entry of data/slugs.json, stamped by
 * scripts/generate-tool-pages.js the day a slug first enters the catalog.
 * Tools without a stamp (backfilled before the field existed is not possible
 * today, but defensive anyway) are excluded rather than guessed.
 */

import slugsJson from '../../data/slugs.json';
import removedSlugsJson from '../../data/removed-slugs.json';
import toolXHandles from '../../data/tool-x-handles.json';
import { getAllTools, type Tool } from './tools';

export interface SlugEntry {
    slug: string;
    name: string;
    company: string;
    category: string;
    addedAt: string;
}

export interface DropDay {
    /** "2026-11-24" */
    date: string;
    /** Live catalog tools added that day. */
    tools: Tool[];
    /** Tools added that day but later removed from the catalog. */
    removed: SlugEntry[];
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Strict YYYY-MM-DD calendar date (rejects e.g. 2026-02-30). */
export function isDropDate(date: string): boolean {
    if (!DATE_RE.test(date)) return false;
    const parsed = new Date(`${date}T00:00:00Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

let _days: DropDay[] | null = null;

/** Every drop day, newest first. */
export function getDropDays(): DropDay[] {
    if (_days) return _days;
    const bySlug = new Map(getAllTools().map(t => [t.slug, t]));
    const grouped = new Map<string, Tool[]>();
    const removedGrouped = new Map<string, SlugEntry[]>();
    for (const entry of slugsJson as SlugEntry[]) {
        if (!isDropDate(entry.addedAt ?? '')) continue;
        const tool = bySlug.get(entry.slug);
        if (!tool) continue;
        const list = grouped.get(entry.addedAt) ?? [];
        list.push(tool);
        grouped.set(entry.addedAt, list);
    }
    for (const entry of removedSlugsJson as SlugEntry[]) {
        if (!isDropDate(entry.addedAt ?? '')) continue;
        const list = removedGrouped.get(entry.addedAt) ?? [];
        list.push(entry);
        removedGrouped.set(entry.addedAt, list);
    }
    _days = [...new Set([...grouped.keys(), ...removedGrouped.keys()])]
        .sort((a, b) => b.localeCompare(a))
        .map(date => ({ date, tools: grouped.get(date) ?? [], removed: removedGrouped.get(date) ?? [] }));
    return _days;
}

/** The most recent drop day, or null when the catalog carries no dates. */
export function getLatestDropDay(): DropDay | null {
    return getDropDays()[0] ?? null;
}

/** "Nov 24, 2026" rendered in UTC so date-only strings never shift back a day. */
export function formatDropDate(date: string): string {
    const parsed = new Date(`${date}T00:00:00Z`);
    if (Number.isNaN(parsed.getTime())) return date;
    return parsed.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

/** "Nov 24" for compact labels. */
export function formatDropDateShort(date: string): string {
    const parsed = new Date(`${date}T00:00:00Z`);
    if (Number.isNaN(parsed.getTime())) return date;
    return parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

export interface DropVelocity {
    latestCount: number;
    weekCount: number;
    monthCount: number;
    totalTools: number;
    totalDays: number;
}

/** Days elapsed between two YYYY-MM-DD UTC dates (a - b). */
export function daysBetweenDropDates(laterDate: string, earlierDate: string): number {
    const a = Date.parse(`${laterDate}T00:00:00Z`);
    const b = Date.parse(`${earlierDate}T00:00:00Z`);
    if (Number.isNaN(a) || Number.isNaN(b)) return Number.POSITIVE_INFINITY;
    return Math.round((a - b) / 86_400_000);
}

/** Total entries (live + removed) in a single drop day. */
export function getDropDayCount(day: DropDay): number {
    return day.tools.length + day.removed.length;
}

export interface DropShareLinks {
    pageUrl: string;
    xUrl: string;
    linkedInUrl: string;
}

// Only use accounts published by the project or its maker. GitHub and X usernames can differ.
const xHandles = new Map(Object.entries(toolXHandles));

function fitsXPost(text: string): boolean {
    // X shortens URLs (including domain-like names such as Bolt.new) to 23 characters.
    // Count wide characters conservatively and reserve two newlines and the dated link.
    const weighted = text.replace(/\S+\.[a-z]{2,}\S*/gi, token => token.padEnd(23))
        .replace(/[^\u0000-\u10ff\u2000-\u200d\u2010-\u201f\u2032-\u2037]/gu, 'xx');
    return weighted.length + 2 + 23 <= 280;
}

// Package names and catalog labels can contain @ without identifying an X account.
function plainText(value: string): string {
    return value.replace(/[@＠](?=\w)/g, '@ ');
}

function buildDropPost(day: DropDay): string {
    const count = getDropDayCount(day);
    const title = count === 1 ? 'New AI coding tool' : `${count} new AI coding tools`;
    const heading = `${title} · ${formatDropDateShort(day.date)}`;
    const seen = new Set<string>();
    const entries = day.tools.map(tool => {
        const handle = xHandles.get(tool.slug);
        let name = plainText(tool.name);
        if (handle && !seen.has(handle.toLowerCase())) {
            name += ` (@${handle})`;
            seen.add(handle.toLowerCase());
        }
        const label = plainText(tool.enriched?.tags?.[0] || tool.categoryShort);
        return { name, detail: `${name} · ${label}` };
    });
    for (const tool of day.removed) {
        const name = plainText(tool.name);
        entries.push({ name, detail: name });
    }

    const lines = entries.map(entry => `• ${entry.detail}`);
    const list = `${heading}\n\n${lines.join('\n')}`;
    const withQuestion = `${list}\n\nWhich one would you try first?`;
    if (count > 1 && fitsXPost(withQuestion)) return withQuestion;
    if (fitsXPost(list)) return list;

    // Keep names and mentions together. Drop labels before omitting whole tools.
    const compact = entries.map(entry => `• ${entry.name}`);
    while (compact.length) {
        const more = count - compact.length;
        const post = `${heading}\n\n${compact.join('\n')}${more ? `\n+${more} more` : ''}`;
        if (fitsXPost(post)) return post;
        compact.pop();
    }
    return heading;
}

/** Build canonical, X, and LinkedIn share URLs for a drop day. */
export function buildDropShareLinks(day: DropDay): DropShareLinks {
    const pageUrl = `https://ai.dosa.dev/new/${day.date}`;
    const params = new URLSearchParams({ text: `${buildDropPost(day)}\n\n${pageUrl}` });

    return {
        pageUrl,
        xUrl: `https://x.com/intent/post?${params}`,
        linkedInUrl: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(pageUrl)}`,
    };
}

/** Summarize catalog drop velocity anchored on the latest drop day. */
export function getDropVelocity(days: DropDay[]): DropVelocity {
    const latest = days[0];
    if (!latest) {
        return { latestCount: 0, weekCount: 0, monthCount: 0, totalTools: 0, totalDays: 0 };
    }
    let weekCount = 0;
    let monthCount = 0;
    let totalTools = 0;
    for (const day of days) {
        const count = getDropDayCount(day);
        totalTools += count;
        const delta = daysBetweenDropDates(latest.date, day.date);
        if (delta >= 0 && delta < 7) weekCount += count;
        if (delta >= 0 && delta < 30) monthCount += count;
    }
    return {
        latestCount: getDropDayCount(latest),
        weekCount,
        monthCount,
        totalTools,
        totalDays: days.length,
    };
}

export interface CalendarCell {
    date: string;
    dayNumber: number;
    inMonth: boolean;
    dropCount: number;
    isLatest: boolean;
}

export interface DropCalendarMonth {
    /** "2026-11" */
    key: string;
    label: string;
    cells: CalendarCell[];
}

/** Build a Monday-first calendar grid for the month of `anchorDate` (YYYY-MM-DD). */
export function buildDropCalendarMonth(
    anchorDate: string,
    days: DropDay[],
    latestDate = anchorDate,
    countByDate?: Map<string, number>,
): DropCalendarMonth {
    const parsed = new Date(`${anchorDate}T00:00:00Z`);
    const year = parsed.getUTCFullYear();
    const month = parsed.getUTCMonth();
    const firstOfMonth = new Date(Date.UTC(year, month, 1));
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const leadingBlanks = (firstOfMonth.getUTCDay() + 6) % 7; // Monday = 0

    const counts = countByDate ?? new Map(days.map(d => [d.date, getDropDayCount(d)]));

    const totalCells = Math.ceil((leadingBlanks + daysInMonth) / 7) * 7;
    const cells: CalendarCell[] = [];
    for (let i = 0; i < totalCells; i++) {
        const cellDate = new Date(Date.UTC(year, month, 1 - leadingBlanks + i));
        const iso = cellDate.toISOString().slice(0, 10);
        const inMonth = cellDate.getUTCMonth() === month;
        cells.push({
            date: iso,
            dayNumber: cellDate.getUTCDate(),
            inMonth,
            dropCount: counts.get(iso) ?? 0,
            isLatest: iso === latestDate,
        });
    }

    const key = `${year}-${String(month + 1).padStart(2, '0')}`;
    const label = firstOfMonth.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
    return { key, label, cells };
}

/**
 * Build contiguous calendar months from the latest drop month back to the earliest,
 * newest first (no future months).
 */
export function buildDropCalendarMonths(days: DropDay[]): DropCalendarMonth[] {
    const latest = days[0];
    const earliest = days[days.length - 1];
    if (!latest || !earliest) return [];

    const start = new Date(`${latest.date}T00:00:00Z`);
    const end = new Date(`${earliest.date}T00:00:00Z`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return [];

    const countByDate = new Map(days.map(d => [d.date, getDropDayCount(d)]));
    let year = start.getUTCFullYear();
    let month = start.getUTCMonth();
    const endYear = end.getUTCFullYear();
    const endMonth = end.getUTCMonth();

    const months: DropCalendarMonth[] = [];
    while (year > endYear || (year === endYear && month >= endMonth)) {
        const anchor = `${year}-${String(month + 1).padStart(2, '0')}-01`;
        months.push(buildDropCalendarMonth(anchor, days, latest.date, countByDate));
        month -= 1;
        if (month < 0) {
            month = 11;
            year -= 1;
        }
    }
    return months;
}
