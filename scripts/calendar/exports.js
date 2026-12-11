import { calendarCopy } from '../../src/lib/calendar/seo.ts';
import { eventPagePath, hasEventPage } from '../../src/lib/calendar/event-pages.ts';
import { MONTHS, monthBySlug } from '../../src/lib/calendar/tokens.ts';

export const EVENT_FIELDS = Object.freeze([
    'id',
    'date',
    'end_date',
    'title',
    'summary',
    'entity',
    'location',
    'model',
    'region',
    'category',
    'tier',
    'source_url',
    'confidence',
    'open_weights',
    'license',
    'attributed_to',
]);

const EVENT_CONFIDENCES = new Set(['confirmed', 'announced', 'expected']);
const SITE = 'https://ai.dosa.dev';

export const FEED_PATHS = Object.freeze({
    events: '/calendar/subscribe.ics',
    'on-this-day': '/calendar/on-this-day.ics',
});

function monthForIndex(index) {
    const slug = MONTHS[index - 1]?.slug;
    return slug ? monthBySlug(slug) : undefined;
}

function copiedEvent(event) {
    const result = {};
    for (const field of EVENT_FIELDS) {
        const value = event[field];
        if (value === undefined) continue;
        result[field] = typeof value === 'string' ? calendarCopy(value) : value;
    }
    return result;
}

function mappedDate(event, year) {
    const match = typeof event.date === 'string' && event.date.match(/^\d{4}-(\d{2})-(\d{2})$/);
    if (!match) return null;
    let month = Number(match[1]);
    let day = Number(match[2]);
    if (event.confidence === 'historical' && month === 2 && day === 29) day = 28;
    return { month, day, iso: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}` };
}

function pageUrl(event, year) {
    if (hasEventPage(event, year)) return `${SITE}${eventPagePath(event, year)}`;
    const date = mappedDate(event, year);
    const month = date && monthForIndex(date.month);
    return month && date && date.day >= 1 && date.day <= 31
        ? `${SITE}/calendar/${year}/${month.slug}#day-${date.day}`
        : `${SITE}/calendar/${year}`;
}

function csvValue(value) {
    if (value === null || value === undefined) return '';
    const text = typeof value === 'string' ? calendarCopy(value) : String(value);
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function escapeIcsText(value) {
    return String(value)
        .replace(/\\/g, '\\\\')
        .replace(/\r\n|\r|\n/g, '\\n')
        .replace(/;/g, '\\;')
        .replace(/,/g, '\\,');
}

function foldLine(line) {
    const parts = [];
    let part = '';
    let octets = 0;
    for (const character of line) {
        const size = Buffer.byteLength(character, 'utf8');
        if (octets + size > 75) {
            parts.push(part);
            part = ' ';
            octets = 1;
        }
        part += character;
        octets += size;
    }
    parts.push(part);
    return parts.join('\r\n');
}

function addDays(iso, amount) {
    const date = new Date(`${iso}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + amount);
    return date.toISOString().slice(0, 10);
}

function icsDate(iso) {
    return iso.replaceAll('-', '');
}

function eventIcsDate(event, kind, year) {
    if (kind === 'events') return event.date;
    const mapped = mappedDate(event, year);
    return mapped?.iso ?? null;
}

function eventSummary(event, kind) {
    if (kind === 'events') return calendarCopy(event.title);
    return `On this day in ${event.date.slice(0, 4)}: ${calendarCopy(event.title)}`;
}

export function buildIcs(events, kind, { year, dataAsOf, feed = false }) {
    if (kind !== 'events' && kind !== 'on-this-day') throw new TypeError(`Unknown calendar export kind: ${kind}`);

    const name = kind === 'events' ? `Agentic Calendar ${year} Events` : `Agentic Calendar ${year} On This Day`;
    const lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//ai.dosa.dev//Agentic Calendar ' + year + '//EN',
        'CALSCALE:GREGORIAN',
        `X-WR-CALNAME:${escapeIcsText(name)}`,
    ];
    if (feed) {
        const description = kind === 'events'
            ? `Dated AI events for ${year} from ai.dosa.dev`
            : 'This day in AI history, from ai.dosa.dev';
        lines.push(
            `NAME:${escapeIcsText(name)}`,
            `X-WR-CALDESC:${escapeIcsText(description)}`,
            'REFRESH-INTERVAL;VALUE=DURATION:P1D',
            'X-PUBLISHED-TTL:P1D',
            `URL:${SITE}/calendar/${year}`,
            `SOURCE;VALUE=URI:${SITE}${FEED_PATHS[kind]}`,
        );
    }
    const records = events.filter((event) => kind === 'events'
        ? EVENT_CONFIDENCES.has(event.confidence) && typeof event.date === 'string' && event.date.startsWith(`${year}-`)
        : event.confidence === 'historical' && typeof event.date === 'string');

    for (const event of records) {
        const start = eventIcsDate(event, kind, year);
        if (!start) continue;
        const end = addDays(kind === 'events' ? event.end_date ?? start : start, 1);
        const mapped = mappedDate(kind === 'events' ? { ...event, date: start } : event, year);
        const month = mapped && monthForIndex(mapped.month);
        if (!month) continue;
        const eventUrl = hasEventPage(event, year)
            ? `${SITE}${eventPagePath(event, year)}`
            : `${SITE}/calendar/${year}/${month.slug}#day-${Number(start.slice(8, 10))}`;
        const summary = eventSummary(event, kind);
        const description = `${calendarCopy(event.summary ?? '')}\nSource: ${event.source_url ?? ''}`;
        const stamp = `${dataAsOf.replaceAll('-', '')}T000000Z`;

        lines.push(
            'BEGIN:VEVENT',
            `UID:${escapeIcsText(`${event.id}@ai.dosa.dev`)}`,
            `DTSTAMP:${stamp}`,
            ...(feed ? [`LAST-MODIFIED:${stamp}`] : []),
            `DTSTART;VALUE=DATE:${icsDate(start)}`,
            `DTEND;VALUE=DATE:${icsDate(end)}`,
            `SUMMARY:${escapeIcsText(summary)}`,
            `DESCRIPTION:${escapeIcsText(description)}`,
            `URL:${escapeIcsText(eventUrl)}`,
            'TRANSP:TRANSPARENT',
            `STATUS:${event.confidence === 'confirmed' ? 'CONFIRMED' : 'TENTATIVE'}`,
        );
        if (typeof event.location === 'string' && event.location.trim()) {
            lines.push(`LOCATION:${escapeIcsText(calendarCopy(event.location))}`);
        }
        lines.push('END:VEVENT');
    }

    lines.push('END:VCALENDAR');
    return `${lines.map(foldLine).join('\r\n')}\r\n`;
}

export function buildCsv(events, { year }) {
    const columns = [...EVENT_FIELDS, 'page_url'];
    const rows = [columns.map(csvValue).join(',')];
    for (const event of events) {
        const row = EVENT_FIELDS.map((field) => csvValue(event[field]));
        row.push(csvValue(pageUrl(event, year)));
        rows.push(row.join(','));
    }
    return `\uFEFF${rows.join('\r\n')}\r\n`;
}

export function buildJson(events, { year, dataAsOf }) {
    const payload = {
        year,
        data_as_of: dataAsOf,
        events: events.map((event) => ({ ...copiedEvent(event), page_url: pageUrl(event, year) })),
    };
    return `${JSON.stringify(payload, null, 2)}\n`;
}
