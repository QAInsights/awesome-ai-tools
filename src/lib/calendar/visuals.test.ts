import { describe, expect, test } from 'bun:test';
import placesData from '../../../data/calendar/places.json';
import { EVENTS, YEAR, buildMonth, daysInMonth, type CalendarEvent } from './data';
import { CATEGORY_COLORS } from './tokens';
import {
    dayDensity,
    layoutTimeline,
    mapPins,
    monthCategoryCounts,
    placeFor,
    project,
} from './visuals';

const places = placesData as {
    cities: Record<string, { lat: number; lon: number; region: string }>;
    entities: Record<string, string>;
    events: Record<string, string | null>;
};

describe('calendar visual logic', () => {
    test('day density matches each month view and includes every day', () => {
        const density = dayDensity(EVENTS, 2027);
        expect(density).toHaveLength(365);

        for (let month = 1; month <= 12; month++) {
            const view = buildMonth(EVENTS, 2027, month);
            const dates = density.filter((day) => day.month === month);
            expect(dates).toHaveLength(daysInMonth(2027, month));
            for (const cell of view.days) {
                const day = density.find((item) => item.iso === cell.iso);
                expect(day?.count).toBe(cell.cards.length + cell.strips.length);
                expect(day?.hero).toBe(cell.cards.some((event) => event.tier === 'hero'));
            }
        }
    });

    test('maps a historical leap-day event to February 28 in a common year', () => {
        const template = EVENTS.find((event) => event.date)!;
        const leapDay: CalendarEvent = { ...template, id: 'synthetic-leap-day', date: '2024-02-29', confidence: 'historical' };
        const february = dayDensity([leapDay], 2027).filter((day) => day.month === 2);
        expect(february.find((day) => day.day === 28)?.count).toBe(1);
        expect(february.find((day) => day.day === 28)?.hero).toBe(leapDay.tier === 'hero');
    });

    test('projects the equator and prime meridian to the center', () => {
        expect(project(0, 0)).toEqual({ x: 500, y: 230.6 });
    });

    test('an explicit null place override beats entity fallback', () => {
        const [id] = Object.entries(places.events).find(([, city]) => city === null)!;
        const event = EVENTS.find((item) => item.id === id)!;
        expect(places.entities[event.entity]).toBeDefined();
        expect(placeFor({ ...event, id: 'entity-fallback-test' })?.city).toBe(places.entities[event.entity]);
        expect(placeFor(event)).toBeNull();
    });

    test('authored place references exist and resolved regions match', () => {
        const eventIds = new Set(EVENTS.map((event) => event.id));
        for (const [id, city] of Object.entries(places.events)) {
            expect(eventIds.has(id)).toBe(true);
            if (city) expect(places.cities[city]).toBeDefined();
        }
        for (const city of Object.values(places.entities)) expect(places.cities[city]).toBeDefined();
        for (const event of EVENTS) {
            const place = placeFor(event);
            if (place && event.region !== 'Global') expect(place.region).toBe(event.region);
        }
    });

    test('pins all 202 placed events and counts five without a place', () => {
        const { pins, unpinned } = mapPins(EVENTS, YEAR);
        expect(pins.reduce((sum, pin) => sum + pin.entries.length, 0)).toBe(202);
        expect(unpinned).toBe(5);
        for (const pin of pins) expect(pin.counts).toHaveLength(12);
        expect(pins.map((pin) => pin.entries.length)).toEqual(
            [...pins].map((pin) => pin.entries.length).sort((a, b) => b - a),
        );
    });

    test('lays out every in-range historical and 2027 dated event once with separated rows', () => {
        const layout = layoutTimeline(EVENTS);
        const dots = layout.lanes.flatMap((lane) => lane.dots);
        const expected = EVENTS.filter((event) => {
            if (!event.date) return false;
            const year = Number(event.date.slice(0, 4));
            return event.confidence === 'historical' ? year >= 2014 && year <= 2027 : year === 2027;
        });
        expect(dots).toHaveLength(expected.length);
        expect(new Set(dots.map((dot) => dot.id)).size).toBe(expected.length);
        expect([...dots.map((dot) => dot.id)].sort()).toEqual([...expected.map((event) => event.id)].sort());
        expect(layout.years.map(({ year }) => year)).toEqual(Array.from({ length: 14 }, (_, index) => 2014 + index));
        for (const lane of layout.lanes) {
            for (const row of new Set(lane.dots.map((dot) => dot.row))) {
                const rowDots = lane.dots.filter((dot) => dot.row === row).sort((a, b) => a.x - b.x);
                for (let index = 1; index < rowDots.length; index++) {
                    expect(rowDots[index]!.x - rowDots[index - 1]!.x).toBeGreaterThanOrEqual(14);
                }
            }
        }
    });

    test('uses the required category colors and June conference count', () => {
        expect(CATEGORY_COLORS).toEqual({
            conference: '#7FA7E8',
            'model-release': '#E98FB0',
            'safety-policy': '#FF9D5C',
            research: '#6FC3A0',
            'chips-compute': '#5B6B8C',
            agents: '#93CC6E',
            'multimodal-devices': '#66CCD1',
            robotics: '#F07060',
            reasoning: '#EDBE47',
            company: '#B49DE6',
            'dev-tools': '#C98A5A',
            evals: '#B5AFA6',
        });
        const june = monthCategoryCounts(EVENTS, 2027).find((month) => month.month === 6)!;
        expect(june.total).toBe(21);
        expect(june.counts.find(([category]) => category === 'conference')?.[1]).toBe(12);
    });
});
