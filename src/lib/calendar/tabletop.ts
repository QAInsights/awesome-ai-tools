import { buildMonth, type CalendarEvent } from './data';
import { MONTHS } from './tokens';

export function tableMonths(year: number, events: CalendarEvent[]) {
    let page = 0; // Zero is the cover.
    return MONTHS.map((theme) => {
        const days = buildMonth(events, year, theme.index + 1).days.map((cell) => {
            const entries = [...cell.strips.map(({ event }) => event), ...cell.cards];
            return {
                page: ++page,
                iso: cell.iso,
                day: cell.day,
                weekday: cell.weekday,
                entries,
                hero: entries.some((entry) => entry.tier === 'hero'),
                startsEvent: cell.strips.some(({ event }) => event.date === cell.iso),
            };
        });
        return { theme, days, first: days[0]! };
    });
}
