export function tabletopTurnTarget(
    monthPages: number[][],
    month: number,
    day: number,
    direction: -1 | 1,
): number | undefined {
    if (month === 0 && direction === -1) return 0;
    const dates = monthPages[month + direction];
    return dates?.[Math.min(day, dates.length) - 1];
}
