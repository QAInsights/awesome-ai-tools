import placesData from '../../../data/calendar/places.json';
import { anniversaryDay, buildMonth, daysInMonth, type CalendarEvent } from './data';

interface PlacesData {
    cities: Record<string, { lat: number; lon: number; region: string }>;
    entities: Record<string, string>;
    events: Record<string, string | null>;
}

const places = placesData as PlacesData;

export const MAP_W = 1000;
export const MAP_H = 392;

export function placeFor(event: CalendarEvent): { city: string; lat: number; lon: number; region: string } | null {
    const hasOverride = Object.prototype.hasOwnProperty.call(places.events, event.id);
    const city = hasOverride ? places.events[event.id] : places.entities[event.entity];
    if (!city) return null;
    const location = places.cities[city];
    return location ? { city, ...location } : null;
}

export function project(lat: number, lon: number): { x: number; y: number } {
    const scale = MAP_W / 360;
    return {
        x: Number(((lon + 180) * scale).toFixed(1)),
        y: Number(((83 - lat) * scale).toFixed(1)),
    };
}

export interface DayDensity {
    iso: string;
    month: number;
    day: number;
    weekday: number;
    week: number;
    column: number;
    count: number;
    hero: boolean;
}

export function dayDensity(events: CalendarEvent[], year: number): DayDensity[] {
    const firstWeekday = new Date(Date.UTC(year, 0, 1)).getUTCDay();
    const weekdayOfDay1 = (month: number) => new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
    const monthWeek = (month: number, day: number) => Math.floor((weekdayOfDay1(month) + day - 1) / 7);
    const weeksIn = (month: number) => monthWeek(month, daysInMonth(year, month)) + 1;
    const monthStarts = Array<number>(13).fill(0);
    monthStarts[1] = 1;
    for (let month = 2; month <= 12; month++) {
        monthStarts[month] = monthStarts[month - 1]! + weeksIn(month - 1) + 1;
    }
    const result: DayDensity[] = [];
    let dayOffset = 0;

    for (let month = 1; month <= 12; month++) {
        const view = buildMonth(events, year, month);
        for (const cell of view.days) {
            const dayOfYear = dayOffset + cell.day - 1;
            result.push({
                iso: cell.iso,
                month,
                day: cell.day,
                weekday: cell.weekday,
                week: Math.floor((firstWeekday + dayOfYear) / 7),
                column: monthStarts[month]! + monthWeek(month, cell.day),
                count: cell.cards.length + cell.strips.length,
                hero: cell.cards.some((event) => event.tier === 'hero'),
            });
        }
        dayOffset += daysInMonth(year, month);
    }

    return result;
}

export function heatmapTracks(days: DayDensity[]): string {
    const monthColumns = Array.from({ length: 12 }, () => new Set<number>());
    for (const day of days) monthColumns[day.month - 1]?.add(day.column);
    return monthColumns.map((columns) => `repeat(${columns.size}, minmax(10px, 1fr))`).join(' 6px ');
}

export function heatmapColumnCount(days: DayDensity[]): number {
    return days.reduce((max, day) => Math.max(max, day.column), 0);
}

const PIXEL_FONT: Readonly<Record<string, readonly string[]>> = {
    S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
    H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
    I: ['###', '.#.', '.#.', '.#.', '.#.', '.#.', '###'],
    P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
    A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
    0: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
    1: ['..#..', '.##..', '#.#..', '..#..', '..#..', '..#..', '#####'],
    2: ['.###.', '#...#', '....#', '..##.', '.#...', '#....', '#####'],
    3: ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
    4: ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
    5: ['#####', '#....', '#....', '####.', '....#', '....#', '####.'],
    6: ['.###.', '#....', '#....', '####.', '#...#', '#...#', '.###.'],
    7: ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
    8: ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
    9: ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'],
};

export function heatmapPixelMessage(days: DayDensity[], year: number) {
    const label = `SHIP AI ${year}`;
    const totalCols = heatmapColumnCount(days);
    const columns = new Set(days.map((day) => day.column));
    const words = label.split(' ').map((word) => Array.from(word, (letter) => PIXEL_FONT[letter]));
    if (words.some((word) => word.some((glyph) => !glyph))) return null;

    const rows = Array.from({ length: 7 }, (_, row) => words
        .map((word) => word.map((glyph) => glyph![row]).join('.'))
        .join('...'));
    const width = rows[0]!.length;
    if (width > columns.size) return null;
    const offset = Math.floor((columns.size - width) / 2);

    return {
        label,
        rows: rows.map((row) => {
            let pixel = -offset;
            return Array.from({ length: totalCols }, (_, col) => (
                columns.has(col + 1) ? row[pixel++] === '#' : null
            ));
        }),
    };
}

export interface MapEntry {
    id: string;
    title: string;
    entity: string;
    month: number;
    day: number;
    year: number | null;
    confidence: string;
}

export interface MapPin {
    city: string;
    x: number;
    y: number;
    region: string;
    counts: number[];
    entries: MapEntry[];
}

export function mapPins(events: CalendarEvent[], year: number): { pins: MapPin[]; unpinned: number } {
    const pinsByCity = new Map<string, MapPin>();
    let unpinned = 0;

    for (const event of events) {
        if (!event.date) continue;
        const historical = event.confidence === 'historical';
        if (!historical && !event.date.startsWith(`${year}-`)) continue;

        const month = Number(event.date.slice(5, 7));
        const day = historical
            ? anniversaryDay(event.date, year, month)
            : Number(event.date.slice(8, 10));
        if (day == null) continue;

        const place = placeFor(event);
        if (!place) {
            unpinned++;
            continue;
        }

        let pin = pinsByCity.get(place.city);
        if (!pin) {
            const point = project(place.lat, place.lon);
            pin = {
                city: place.city,
                x: point.x,
                y: point.y,
                region: place.region,
                counts: Array.from({ length: 12 }, () => 0),
                entries: [],
            };
            pinsByCity.set(place.city, pin);
        }
        pin.counts[month - 1]!++;
        pin.entries.push({
            id: event.id,
            title: event.title,
            entity: event.entity,
            month,
            day,
            year: historical ? Number(event.date.slice(0, 4)) : null,
            confidence: event.confidence,
        });
    }

    const pins = [...pinsByCity.values()];
    for (const pin of pins) {
        pin.entries.sort((a, b) => a.month - b.month || a.day - b.day || a.title.localeCompare(b.title));
    }
    pins.sort((a, b) =>
        b.counts.reduce((sum, count) => sum + count, 0) - a.counts.reduce((sum, count) => sum + count, 0)
        || a.city.localeCompare(b.city),
    );

    return { pins, unpinned };
}

export interface TimelineDot {
    id: string;
    title: string;
    entity: string;
    date: string;
    x: number;
    row: number;
    month: number;
    day: number;
    hero: boolean;
    future: boolean;
}

export interface TimelineLane {
    key: string;
    label: string;
    lab: boolean;
    rows: number;
    dots: TimelineDot[];
}

export interface TimelineLayout {
    width: number;
    years: { year: number; x: number; width: number }[];
    lanes: TimelineLane[];
}

const LABS = [
    { key: 'openai', label: 'OpenAI', entities: ['OpenAI'] },
    { key: 'google', label: 'Google', entities: ['Google'] },
    { key: 'google-deepmind', label: 'Google DeepMind', entities: ['Google DeepMind'] },
    { key: 'anthropic', label: 'Anthropic', entities: ['Anthropic'] },
    { key: 'nvidia', label: 'NVIDIA', entities: ['NVIDIA'] },
    { key: 'meta', label: 'Meta', entities: ['Meta'] },
    { key: 'mistral-ai', label: 'Mistral AI', entities: ['Mistral AI'] },
    { key: 'deepseek', label: 'DeepSeek', entities: ['DeepSeek'] },
    { key: 'alibaba', label: 'Alibaba', entities: ['Alibaba', 'Alibaba Cloud'] },
    { key: 'microsoft', label: 'Microsoft', entities: ['Microsoft', 'Microsoft Research'] },
] as const;

function dayOfYear(iso: string): number {
    const year = Number(iso.slice(0, 4));
    return Math.floor((Date.parse(`${iso}T00:00:00Z`) - Date.UTC(year, 0, 1)) / 86_400_000) + 1;
}

function daysInYear(year: number): number {
    return daysInMonth(year, 2) === 29 ? 366 : 365;
}

export function layoutTimeline(events: CalendarEvent[]): TimelineLayout {
    const included = events.filter((event) => {
        if (!event.date) return false;
        const eventYear = Number(event.date.slice(0, 4));
        return event.confidence === 'historical'
            ? eventYear >= 2014 && eventYear <= 2027
            : eventYear === 2027;
    });

    const years: TimelineLayout['years'] = [];
    let width = 0;
    for (let year = 2014; year <= 2027; year++) {
        const count = included.filter((event) => Number(event.date!.slice(0, 4)) === year).length;
        const yearWidth = Math.max(72, count * 12);
        years.push({ year, x: width, width: yearWidth });
        width += yearWidth;
    }

    const labLaneByEntity = new Map<string, string>();
    for (const lab of LABS) {
        for (const entity of lab.entities) labLaneByEntity.set(entity, lab.key);
    }
    const lanes: TimelineLane[] = [
        ...LABS.map(({ key, label }) => ({ key, label, lab: true, rows: 0, dots: [] })),
        { key: 'policy', label: 'Policy & governments', lab: false, rows: 0, dots: [] },
        { key: 'conferences', label: 'Conferences', lab: false, rows: 0, dots: [] },
        { key: 'everyone-else', label: 'Everyone else', lab: false, rows: 0, dots: [] },
    ];
    const lanesByKey = new Map(lanes.map((lane) => [lane.key, lane]));

    for (const event of included) {
        const originalYear = Number(event.date!.slice(0, 4));
        const laneKey = labLaneByEntity.get(event.entity)
            ?? (event.category === 'safety-policy' ? 'policy' : event.category === 'conference' ? 'conferences' : 'everyone-else');
        const year = years[originalYear - 2014]!;
        const day = dayOfYear(event.date!);
        const month = Number(event.date!.slice(5, 7));
        const calendarDay = event.confidence === 'historical'
            ? anniversaryDay(event.date!, 2027, month)
            : Number(event.date!.slice(8, 10));
        lanesByKey.get(laneKey)!.dots.push({
            id: event.id,
            title: event.title,
            entity: event.entity,
            date: event.date!,
            x: year.x + year.width * (day - 0.5) / daysInYear(originalYear),
            row: 0,
            month,
            day: calendarDay ?? Number(event.date!.slice(8, 10)),
            hero: event.confidence === 'historical' && event.tier === 'hero',
            future: event.confidence !== 'historical',
        });
    }

    for (const lane of lanes) {
        lane.dots.sort((a, b) => a.x - b.x || a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
        const rowEnds: number[] = [];
        for (const dot of lane.dots) {
            let row = rowEnds.findIndex((end) => dot.x - end >= 14);
            if (row === -1) row = rowEnds.length;
            rowEnds[row] = dot.x;
            dot.row = row;
        }
        lane.rows = rowEnds.length;
    }

    return { width, years, lanes };
}

export function monthCategoryCounts(
    events: CalendarEvent[],
    year: number,
): { month: number; total: number; counts: [string, number][] }[] {
    return Array.from({ length: 12 }, (_, index) => {
        const month = index + 1;
        const entries = buildMonth(events, year, month).entries;
        const categories = new Map<string, number>();
        for (const { event } of entries) categories.set(event.category, (categories.get(event.category) ?? 0) + 1);
        const counts = [...categories.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
        return { month, total: entries.length, counts };
    });
}
