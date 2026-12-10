import type { MonthView } from './data';
import type { MonthTheme } from './tokens';

/** Big-day card colors, taking the month's three hero colors in turn by day order. */
export function heroColors(view: MonthView, theme: MonthTheme): Map<string, string> {
    const colors = new Map<string, string>();
    for (const cell of view.days) {
        for (const event of cell.cards) {
            if (event.tier === 'hero' && !colors.has(event.id)) colors.set(event.id, theme.heroColors[colors.size % 3]!);
        }
    }
    return colors;
}
