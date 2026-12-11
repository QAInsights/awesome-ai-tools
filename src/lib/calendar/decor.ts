import type { MonthView } from './data';

export interface DecorLogo {
    day: number;
    entity: string;
    rotate: number;
}

function seedFor(value: string): number {
    let seed = 0x811c9dc5;
    for (const character of value) {
        seed = Math.imul(seed ^ character.charCodeAt(0), 0x01000193);
    }
    return seed >>> 0;
}

export function randomFromSeed(seed: number): () => number {
    let state = seed;
    return () => {
        let value = state += 0x6d2b79f5;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

function shuffled<T>(items: T[], random: () => number): T[] {
    const result = [...items];
    for (let index = result.length - 1; index > 0; index--) {
        const swapIndex = Math.floor(random() * (index + 1));
        [result[index], result[swapIndex]] = [result[swapIndex]!, result[index]!];
    }
    return result;
}

export function decorLogos(view: MonthView, entitiesWithLogos: string[], count = 4): DecorLogo[] {
    const availableDays = view.days.filter((day) => !day.cards.length && !day.strips.length);
    const entities = [...new Set(entitiesWithLogos)];
    const entitiesInMonth = new Set(view.entries.map(({ event }) => event.entity));
    const random = randomFromSeed(seedFor(`${view.year}-${view.month}`));
    const candidates = [
        ...shuffled(entities.filter((entity) => entitiesInMonth.has(entity)), random),
        ...shuffled(entities.filter((entity) => !entitiesInMonth.has(entity)), random),
    ];
    const total = Math.min(4, Math.max(0, Number.isFinite(count) ? Math.floor(count) : 0), availableDays.length, candidates.length);
    if (!total) return [];

    return shuffled(availableDays, random).slice(0, total).map((day, index) => ({
        day: day.day,
        entity: candidates[index]!,
        rotate: Math.round(random() * 28) - 14,
    }));
}
