import type { CalendarEvent } from './data';
import { eventPagePath, hasEventPage } from './event-pages';
import { MONTHS } from './tokens';

export type CalView = 'day' | 'week' | 'month' | 'schedule';
export type SearchScope = 'all' | 'month' | 'open' | 'conference' | 'history';

export interface ViewState {
    view: CalView;
    date: string;
}

export interface ScheduleEntry {
    event: CalendarEvent;
    continues: boolean;
}

export interface ScheduleGroup {
    iso: string;
    running: ScheduleEntry[];
    history: CalendarEvent[];
}

export interface SearchHit {
    kind: 'event' | 'month';
    event?: CalendarEvent;
    month?: number;
    href: string;
    score: number;
}

const pad = (value: number) => String(value).padStart(2, '0');
const TIER_RANK = { hero: 0, standard: 1, minor: 2 } as const;
const VIEWS = new Set<CalView>(['day', 'week', 'month', 'schedule']);

function utcDate(year: number, month: number, day: number): Date {
    const date = new Date(0);
    date.setUTCFullYear(year, month - 1, day);
    date.setUTCHours(0, 0, 0, 0);
    return date;
}

function isoFromDate(date: Date): string {
    return `${String(date.getUTCFullYear()).padStart(4, '0')}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

function dateParts(iso: string): [number, number, number] | null {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const date = utcDate(year, month, day);
    if (date.getUTCFullYear() !== year || date.getUTCMonth() + 1 !== month || date.getUTCDate() !== day) return null;
    return [year, month, day];
}

function isIsoDate(value: string | null): value is string {
    return value !== null && dateParts(value) !== null;
}

function daysInMonth(year: number, month: number): number {
    return utcDate(year, month + 1, 0).getUTCDate();
}

function addDays(iso: string, amount: number): string {
    const parts = dateParts(iso);
    if (!parts) return iso;
    const [year, month, day] = parts;
    return isoFromDate(utcDate(year, month, day + amount));
}

function clampedDate(year: number, month: number, day: number): string {
    return isoFromDate(utcDate(year, month, Math.min(day, daysInMonth(year, month))));
}

function dateYear(iso: string): number {
    return Number(iso.slice(0, 4));
}

function dateMonth(iso: string): number {
    return Number(iso.slice(5, 7));
}

function displayDate(iso: string, options: Intl.DateTimeFormatOptions): string {
    const parts = dateParts(iso);
    if (!parts) return iso;
    return new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' }).format(utcDate(...parts));
}

export function formatCalendarDateRange(startIso: string, endIso: string): string {
    const start = dateParts(startIso);
    const end = dateParts(endIso);
    if (!start || !end) return `${startIso} to ${endIso}`;
    const [startYear, startMonth, startDay] = start;
    const [endYear, endMonth, endDay] = end;
    const from = `${MONTHS[startMonth - 1]!.short} ${startDay}`;
    const to = startYear === endYear && startMonth === endMonth
        ? String(endDay)
        : `${MONTHS[endMonth - 1]!.short} ${endDay}`;
    return `${from} to ${to}`;
}

export function todayInYear(year: number, now: Date = new Date()): string {
    const month = now.getMonth() + 1;
    return clampedDate(year, month, now.getDate());
}

export function weekStart(iso: string): string {
    const parts = dateParts(iso);
    if (!parts) return iso;
    const weekday = utcDate(...parts).getUTCDay();
    return addDays(iso, -weekday);
}

export function weekDays(iso: string): string[] {
    const first = weekStart(iso);
    return Array.from({ length: 7 }, (_, index) => addDays(first, index));
}

export function weekPanelDate(week: string[], selected: string, datesWithEntries: string[]): string | null {
    if (week.includes(selected)) return selected;
    const populated = new Set(datesWithEntries);
    return week.find((date) => populated.has(date)) ?? null;
}

function shiftTarget(state: ViewState, dir: -1 | 1): Date | null {
    const parts = dateParts(state.date);
    if (!parts) return null;
    const [year, month, day] = parts;
    if (state.view === 'month') return utcDate(year, month + dir, 1);
    const amount = state.view === 'day' ? dir : dir * 7;
    const shifted = dateParts(addDays(state.date, amount));
    return shifted ? utcDate(...shifted) : null;
}

export function shiftDate(state: ViewState, dir: -1 | 1): string {
    const year = dateYear(state.date);
    const target = shiftTarget(state, dir);
    if (!target) return state.date;
    const minimum = utcDate(year, 1, 1);
    const maximum = utcDate(year, 12, 31);
    if (target < minimum) return isoFromDate(minimum);
    if (target > maximum) return isoFromDate(maximum);
    return isoFromDate(target);
}

export function canShift(state: ViewState, dir: -1 | 1, year: number): boolean {
    if (dateYear(state.date) !== year) return false;
    const target = shiftTarget(state, dir);
    if (!target) return false;
    if (state.view === 'week') {
        const targetWeek = weekDays(isoFromDate(target));
        const minimum = isoFromDate(utcDate(year, 1, 1));
        const maximum = isoFromDate(utcDate(year, 12, 31));
        return targetWeek[6]! >= minimum && targetWeek[0]! <= maximum;
    }
    return target >= utcDate(year, 1, 1) && target <= utcDate(year, 12, 31);
}

export function monthSlugOf(iso: string): string {
    return MONTHS[dateMonth(iso) - 1]?.slug ?? '';
}

export function viewHref(state: ViewState, year: number): string {
    const monthUrl = `/calendar/${year}/${monthSlugOf(state.date)}`;
    if (state.view === 'month') return monthUrl;
    return `${monthUrl}?view=${state.view}&date=${state.date}`;
}

export function parseViewState(search: string, pageMonth: number, year: number, today: string): ViewState {
    const params = new URLSearchParams(search);
    const requestedView = params.get('view');
    const view = requestedView && VIEWS.has(requestedView as CalView) ? requestedView as CalView : 'month';
    const fallback = dateYear(today) === year && dateMonth(today) === pageMonth
        ? today
        : `${year}-${pad(pageMonth)}-01`;
    const requestedDate = params.get('date');
    const date = isIsoDate(requestedDate) && dateYear(requestedDate) === year ? requestedDate : fallback;
    return { view, date };
}

export function viewTitle(state: ViewState): { title: string; sub?: string } {
    const year = dateYear(state.date);
    const month = MONTHS[dateMonth(state.date) - 1]!;
    if (state.view === 'month') return { title: `${month.name} ${year}` };
    if (state.view === 'schedule') return { title: `From ${displayDate(state.date, { month: 'long', day: 'numeric' })}` };
    if (state.view === 'day') {
        return { title: displayDate(state.date, { weekday: 'long', month: 'long', day: 'numeric' }) };
    }

    const days = weekDays(state.date);
    const first = days[0]!;
    const last = days[6]!;
    const firstMonth = dateMonth(first);
    const lastMonth = dateMonth(last);
    const title = firstMonth === lastMonth
        ? `${displayDate(first, { month: 'short', day: 'numeric' }).replace(/(\D)\s+(\d+)$/, '$1 $2')} to ${Number(last.slice(8, 10))}`
        : `${displayDate(first, { month: 'short', day: 'numeric' })} to ${displayDate(last, { month: 'short', day: 'numeric' })}`;
    return { title, sub: String(year) };
}

function anniversaryInYear(event: CalendarEvent, year: number): string | null {
    if (!event.date || event.confidence !== 'historical') return null;
    const month = Number(event.date.slice(5, 7));
    const day = Number(event.date.slice(8, 10));
    return clampedDate(year, month, day);
}

export function eventsOnDay(events: CalendarEvent[], iso: string): { running: CalendarEvent[]; history: CalendarEvent[] } {
    const parts = dateParts(iso);
    if (!parts) return { running: [], history: [] };
    const [year] = parts;
    const running = events
        .filter((event) =>
            event.confidence !== 'historical' &&
            event.date !== null &&
            event.date <= iso &&
            (event.end_date ?? event.date) >= iso,
        )
        .sort((a, b) =>
            a.date!.localeCompare(b.date!) ||
            (b.end_date ?? b.date!).localeCompare(a.end_date ?? a.date!),
        );
    const history = events
        .filter((event) => anniversaryInYear(event, year) === iso)
        .sort((a, b) => TIER_RANK[a.tier] - TIER_RANK[b.tier] || b.date!.localeCompare(a.date!));
    return { running, history };
}

export function scheduleGroups(events: CalendarEvent[], fromIso: string, maxGroups: number): ScheduleGroup[] {
    const parts = dateParts(fromIso);
    if (!parts || !Number.isFinite(maxGroups) && maxGroups !== Infinity) return [];
    const [year] = parts;
    const yearEnd = `${year}-12-31`;
    const byDate = new Map<string, ScheduleGroup>();
    const groupFor = (iso: string): ScheduleGroup => {
        let group = byDate.get(iso);
        if (!group) {
            group = { iso, running: [], history: [] };
            byDate.set(iso, group);
        }
        return group;
    };

    for (const event of events) {
        if (event.confidence === 'historical') {
            const iso = eventDayInYear(event, year);
            if (iso && iso >= fromIso && iso <= yearEnd) groupFor(iso).history.push(event);
            continue;
        }
        if (!event.date || event.date > yearEnd || (event.end_date ?? event.date) < fromIso) continue;
        const continues = event.date < fromIso;
        const iso = continues ? fromIso : event.date;
        groupFor(iso).running.push({ event, continues });
    }

    const groups = [...byDate.values()].sort((a, b) => a.iso.localeCompare(b.iso));
    for (const group of groups) {
        group.running.sort((a, b) =>
            a.event.date!.localeCompare(b.event.date!) ||
            (b.event.end_date ?? b.event.date!).localeCompare(a.event.end_date ?? a.event.date!),
        );
        group.history.sort((a, b) => TIER_RANK[a.tier] - TIER_RANK[b.tier] || b.date!.localeCompare(a.date!));
    }
    return groups.slice(0, Math.max(0, Math.floor(maxGroups)));
}

export function eventDayInYear(event: CalendarEvent, year: number): string | null {
    const anniversary = anniversaryInYear(event, year);
    if (anniversary) return anniversary;
    if (event.confidence === 'historical' || !event.date || dateYear(event.date) !== year) return null;
    return event.date;
}

function normalise(value: string): string {
    return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

function eventFields(event: CalendarEvent): string[] {
    return [
        event.title,
        event.entity,
        event.model ?? '',
        event.location ?? '',
        event.region,
        event.summary,
        event.category,
    ].map(normalise);
}

function eventScore(event: CalendarEvent, query: string, terms: string[]): number {
    const title = normalise(event.title);
    if (title.startsWith(query)) return 100;
    const titleWords = title.split(/\s+/);
    if (terms.some((term) => titleWords.some((word) => word.startsWith(term)))) return 60;
    if (title.includes(query)) return 40;
    if ([event.entity, event.model ?? ''].some((value) => normalise(value).includes(query))) return 30;
    return 10;
}

function eventHref(event: CalendarEvent, year: number): string {
    if (hasEventPage(event, year)) return eventPagePath(event, year);
    if (event.confidence === 'prediction') return `/calendar/${year}/december#predictions`;
    if (event.confidence === 'expected' && !event.date) return `/calendar/${year}#cal-year-undated-h`;
    const date = eventDayInYear(event, year);
    return date ? viewHref({ view: 'day', date }, year) : `/calendar/${year}`;
}

function matchesMonthScope(event: CalendarEvent, year: number, month: number): boolean {
    if (event.confidence === 'prediction') return month === 12;
    if (event.confidence === 'historical') {
        const date = eventDayInYear(event, year);
        return date !== null && dateMonth(date) === month;
    }
    if (!event.date || dateYear(event.date) !== year) return false;
    const monthStart = isoFromDate(utcDate(year, month, 1));
    const nextMonth = isoFromDate(utcDate(year, month + 1, 1));
    return event.date < nextMonth && (event.end_date ?? event.date) >= monthStart;
}

export const SEARCH_RESULT_LIMIT = 8;

export function searchCalendarWithTotal(
    events: CalendarEvent[],
    query: string,
    opts: { scope: SearchScope; pageMonth: number; year: number; limit?: number },
): { hits: SearchHit[]; total: number; eventResultsCapped: boolean } {
    const normalizedQuery = normalise(query.trim());
    if (!normalizedQuery) return { hits: [], total: 0, eventResultsCapped: false };
    const terms = normalizedQuery.split(/\s+/).filter(Boolean);
    if (!terms.length) return { hits: [], total: 0, eventResultsCapped: false };

    const matchingEvents = events
        .filter((event) => {
            if (opts.scope === 'open' && event.open_weights !== true) return false;
            if (opts.scope === 'conference' && event.category !== 'conference') return false;
            if (opts.scope === 'history' && event.confidence !== 'historical') return false;
            if (opts.scope === 'month' && !matchesMonthScope(event, opts.year, opts.pageMonth)) return false;
            const fields = eventFields(event);
            return terms.every((term) => fields.some((field) => field.includes(term)));
        })
        .map((event) => ({ event, score: eventScore(event, normalizedQuery, terms) }))
        .sort((a, b) => {
            const score = b.score - a.score;
            if (score) return score;
            const dateA = eventDayInYear(a.event, opts.year) ?? a.event.date ?? '9999-99-99';
            const dateB = eventDayInYear(b.event, opts.year) ?? b.event.date ?? '9999-99-99';
            return dateA.localeCompare(dateB);
        });

    const matchingMonths = opts.scope === 'all' || opts.scope === 'month'
        ? MONTHS
            .filter((month) =>
                (opts.scope !== 'month' || month.index + 1 === opts.pageMonth) &&
                [month.name, month.theme].some((value) => normalise(value).includes(normalizedQuery)),
            )
        : [];

    const eventLimit = Math.max(0, opts.limit ?? SEARCH_RESULT_LIMIT);
    const hits: SearchHit[] = [
        ...matchingEvents.slice(0, eventLimit).map(({ event, score }) => ({
            kind: 'event' as const,
            event,
            href: eventHref(event, opts.year),
            score,
        })),
        ...matchingMonths.slice(0, 2).map((month) => ({
            kind: 'month' as const,
            month: month.index + 1,
            href: `/calendar/${opts.year}/${month.slug}`,
            score: 0,
        })),
    ];
    return {
        hits,
        total: matchingEvents.length + matchingMonths.length,
        eventResultsCapped: matchingEvents.length > eventLimit,
    };
}

export function searchCalendar(
    events: CalendarEvent[],
    query: string,
    opts: { scope: SearchScope; pageMonth: number; year: number; limit?: number },
): SearchHit[] {
    return searchCalendarWithTotal(events, query, opts).hits;
}
