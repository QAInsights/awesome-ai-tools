import type { CalendarEvent } from './data';
import { calendarCopy, eventLocation, schemaItem } from './seo';

const SITE = 'https://ai.dosa.dev';

export function hasEventPage(event: CalendarEvent, year: number): boolean {
    return Boolean(
        event.date?.startsWith(`${year}-`) &&
        (event.confidence === 'confirmed' || event.confidence === 'announced'),
    );
}

export function hasEventRsvp(event: CalendarEvent, year: number, today = new Date().toISOString().slice(0, 10)): boolean {
    return event.category === 'conference' && event.date !== null && event.date >= today && hasEventPage(event, year);
}

export function eventPageEvents(events: CalendarEvent[], year: number): CalendarEvent[] {
    return events
        .filter((event) => hasEventPage(event, year))
        .sort((a, b) => a.date!.localeCompare(b.date!) || a.title.localeCompare(b.title));
}

export function yearCrew(events: CalendarEvent[], year: number): { entity: string; event: CalendarEvent }[] {
    const firstByEntity = new Map<string, CalendarEvent>();
    for (const event of eventPageEvents(events, year)) {
        if (!firstByEntity.has(event.entity)) firstByEntity.set(event.entity, event);
    }
    return [...firstByEntity].map(([entity, event]) => ({ entity, event }));
}

export function eventPagePath(event: CalendarEvent, year: number): string {
    return `/calendar/${year}/events/${event.id}`;
}

export function shortDate(iso: string): string {
    const month = new Date(`${iso}T00:00:00Z`).toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
    return `${month} ${Number(iso.slice(8, 10))}`;
}

export function endDateLabel(start: string, end: string): string {
    return start.slice(5, 7) === end.slice(5, 7) ? String(Number(end.slice(8, 10))) : shortDate(end);
}

function addDays(iso: string, days: number): string {
    const date = new Date(`${iso}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
}

function eventDates(event: CalendarEvent): { start: string; end: string } {
    if (!event.date) throw new TypeError(`Event ${event.id} has no date`);
    return { start: event.date, end: addDays(event.end_date ?? event.date, 1) };
}

function eventPageUrl(event: CalendarEvent): string {
    if (!event.date) throw new TypeError(`Event ${event.id} has no date`);
    return new URL(eventPagePath(event, Number(event.date.slice(0, 4))), SITE).href;
}

export function eventPageSchemaItem(event: CalendarEvent, year: number): Record<string, unknown> | undefined {
    const item = schemaItem(event);
    return item ? { ...item, url: new URL(eventPagePath(event, year), SITE).href, sameAs: event.source_url } : undefined;
}

export function googleCalendarUrl(event: CalendarEvent): string {
    const { start, end } = eventDates(event);
    const details = `${calendarCopy(event.summary)}\n${eventPageUrl(event)}`;
    const location = eventLocation(event) ?? '';
    return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(calendarCopy(event.title))}` +
        `&dates=${start.replaceAll('-', '')}/${end.replaceAll('-', '')}` +
        `&details=${encodeURIComponent(details)}&location=${encodeURIComponent(location)}`;
}

export function outlookCalendarUrl(event: CalendarEvent): string {
    const { start, end } = eventDates(event);
    const body = `${calendarCopy(event.summary)}\n${eventPageUrl(event)}`;
    const location = eventLocation(event) ?? '';
    return `https://outlook.live.com/calendar/0/action/compose?subject=${encodeURIComponent(calendarCopy(event.title))}` +
        `&startdt=${encodeURIComponent(start)}&enddt=${encodeURIComponent(end)}&allday=true` +
        `&body=${encodeURIComponent(body)}&location=${encodeURIComponent(location)}`;
}
