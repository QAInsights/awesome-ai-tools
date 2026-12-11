import type { CalendarEvent } from './data';
import { countdown } from './live';
import { mascotSvg } from './mascot';
import { endDateLabel, shortDate } from './event-pages';
import { MONTHS } from './tokens';

function escapeXml(value: string): string {
    return value
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&apos;');
}

function displayTitle(title: string): string {
    if (title.length <= 38) return title;
    return `${title.slice(0, 37).trimEnd()}…`;
}

function countdownLabel(event: CalendarEvent, now: Date): string {
    if (!event.date) throw new TypeError(`Event ${event.id} has no date`);
    const state = countdown(event.date, event.end_date ?? event.date, now);
    if (state.state === 'live' || state.state === 'past') return state.label;
    const distance = state.days === 1 ? 'Tomorrow' : `in ${state.days} days`;
    const date = event.end_date && event.end_date !== event.date
        ? `${shortDate(event.date)} to ${endDateLabel(event.date, event.end_date)}`
        : shortDate(event.date);
    return `${distance} · ${date}`;
}

export function countdownBadgeSvg(event: CalendarEvent, now: Date): string {
    if (!event.date) throw new TypeError(`Event ${event.id} has no date`);
    const month = MONTHS[Number(event.date.slice(5, 7)) - 1];
    if (!month) throw new TypeError(`Event ${event.id} has an invalid month`);
    const title = displayTitle(event.title);
    const label = countdownLabel(event, now);
    const mascot = mascotSvg(event.entity, 64, { idSuffix: 'badge' });
    return `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="96" viewBox="0 0 480 96" role="img" aria-label="${escapeXml(`${title}: ${label}`)}">
<rect width="480" height="96" rx="18" fill="${month.color}"/>
<svg x="12" y="16" width="64" height="64" aria-hidden="true">${mascot}</svg>
<text x="90" y="34" fill="#1B1A2E" font-family="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" font-size="18" font-weight="750">${escapeXml(title)}</text>
<text x="90" y="57" fill="#1B1A2E" font-family="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" font-size="13" font-weight="650">${escapeXml(label)}</text>
<text x="90" y="79" fill="#1B1A2E" fill-opacity=".72" font-family="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" font-size="10" font-weight="600">ai.dosa.dev/calendar</text>
</svg>`;
}
