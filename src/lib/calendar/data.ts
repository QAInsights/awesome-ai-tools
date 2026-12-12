import dataset from '../../../data/calendar/events.json';
import config from '../../../calendar.config.json';

export interface CalendarEvent {
    id: string;
    date: string | null;
    end_date?: string;
    title: string;
    summary: string;
    entity: string;
    location?: string | null;
    model: string | null;
    region: string;
    category: string;
    tier: 'hero' | 'standard' | 'minor';
    source_url: string;
    source_type: string;
    organizer_url?: string;
    extra_sources?: { url: string; type: string }[];
    confidence: 'historical' | 'confirmed' | 'announced' | 'expected' | 'prediction';
    open_weights?: boolean;
    license?: string;
    attributed_to?: string;
    note?: string;
    last_verified: string;
}

export const YEAR: number = config.year;
export const TITLE: string = config.title;
export const DATA_AS_OF: string = dataset.data_as_of;
export const EVENTS = dataset.events as CalendarEvent[];

/** A dated event of the calendar year, drawn as a bar across the days it runs. */
export interface Strip {
    event: CalendarEvent;
    lane: number;
    /** First and last day of the bar inside this month. */
    from: number;
    to: number;
}

export interface DayCell {
    day: number;
    iso: string;
    weekday: number;
    /** "On this day" history, most important first. */
    cards: CalendarEvent[];
    /** Calendar-year events running on this day, by lane. */
    strips: Strip[];
}

export interface MonthView {
    year: number;
    month: number; // 1-12
    days: DayCell[];
    /** Rows of seven; null pads days outside the month. */
    weeks: (DayCell | null)[][];
    lanes: number;
    strips: Strip[];
    /** Every event shown this month, in day order. */
    entries: { day: number; event: CalendarEvent }[];
}

const TIER_RANK = { hero: 0, standard: 1, minor: 2 } as const;
const pad = (n: number) => String(n).padStart(2, '0');

export function daysInMonth(year: number, month: number): number {
    return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Day of `month` a past event is remembered on; Feb 29 falls back to Feb 28 in common years. */
export function anniversaryDay(date: string, year: number, month: number): number | null {
    if (Number(date.slice(5, 7)) !== month) return null;
    return Math.min(Number(date.slice(8, 10)), daysInMonth(year, month));
}

export function eventYear(event: CalendarEvent): number | null {
    return event.date ? Number(event.date.slice(0, 4)) : null;
}

export function buildMonth(events: CalendarEvent[], year: number, month: number): MonthView {
    const total = daysInMonth(year, month);
    const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
    const monthStart = `${year}-${pad(month)}-01`;
    const monthEnd = `${year}-${pad(month)}-${pad(total)}`;

    const days: DayCell[] = Array.from({ length: total }, (_, i) => ({
        day: i + 1,
        iso: `${year}-${pad(month)}-${pad(i + 1)}`,
        weekday: (firstWeekday + i) % 7,
        cards: [],
        strips: [],
    }));
    const entries: MonthView['entries'] = [];

    for (const event of events) {
        if (event.confidence !== 'historical' || !event.date) continue;
        const day = anniversaryDay(event.date, year, month);
        if (day == null) continue;
        days[day - 1]!.cards.push(event);
        entries.push({ day, event });
    }
    for (const cell of days) {
        cell.cards.sort((a, b) => TIER_RANK[a.tier] - TIER_RANK[b.tier] || b.date!.localeCompare(a.date!));
    }

    const running = events
        .filter((e) => e.confidence !== 'historical' && e.date && e.date <= monthEnd && (e.end_date ?? e.date) >= monthStart)
        .sort((a, b) => a.date!.localeCompare(b.date!) || (b.end_date ?? b.date!).localeCompare(a.end_date ?? a.date!));
    const laneEnds: number[] = [];
    const strips: Strip[] = [];
    for (const event of running) {
        const from = event.date! < monthStart ? 1 : Number(event.date!.slice(8, 10));
        const end = event.end_date ?? event.date!;
        const to = end > monthEnd ? total : Number(end.slice(8, 10));
        let lane = laneEnds.findIndex((last) => last < from);
        if (lane === -1) lane = laneEnds.length;
        laneEnds[lane] = to;
        const strip = { event, lane, from, to };
        strips.push(strip);
        for (let d = from; d <= to; d++) days[d - 1]!.strips.push(strip);
        entries.push({ day: from, event });
    }

    entries.sort((a, b) => a.day - b.day || TIER_RANK[a.event.tier] - TIER_RANK[b.event.tier]);

    const cells: (DayCell | null)[] = [...Array(firstWeekday).fill(null), ...days];
    while (cells.length % 7) cells.push(null);
    const weeks = Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));

    return { year, month, days, weeks, lanes: laneEnds.length, strips, entries };
}

export function formatRange(event: CalendarEvent): string {
    if (!event.date) return 'Date to be announced';
    const fmt = (iso: string, withMonth: boolean) =>
        new Date(`${iso}T00:00:00Z`).toLocaleString('en-US', { timeZone: 'UTC', day: 'numeric', ...(withMonth ? { month: 'short' } : {}) });
    if (!event.end_date || event.end_date === event.date) return fmt(event.date, true);
    const sameMonth = event.date.slice(0, 7) === event.end_date.slice(0, 7);
    return `${fmt(event.date, true)} – ${fmt(event.end_date, !sameMonth)}`;
}

export const CONFIDENCE_LABEL: Record<CalendarEvent['confidence'], string> = {
    historical: 'On this day',
    confirmed: 'Confirmed',
    announced: 'Announced, may change',
    expected: 'Expected',
    prediction: 'Prediction',
};

export function formatDate(iso: string): string {
    return new Date(`${iso}T00:00:00Z`).toLocaleString('en-US', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });
}
