import { describe, expect, test } from 'bun:test';
import { FIREFLY, INK, MONTH_PALETTES, MONTHS, MORNING_FOG, PAPER } from './tokens';

const hexChannels = (hex: string) => hex.slice(1).match(/.{2}/g)!.map((channel) => Number.parseInt(channel, 16));

const linearChannel = (channel: number) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
};

const luminanceOf = (channels: number[]) => {
    const [red, green, blue] = channels.map((channel) => linearChannel(channel));
    return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
};

const luminance = (hex: string) => {
    const channels = hexChannels(hex);
    return luminanceOf(channels);
};

const contrastRatio = (first: number, second: number) => {
    const [lighter, darker] = [first, second].sort((a, b) => b - a);
    return (lighter! + 0.05) / (darker! + 0.05);
};

const contrast = (first: string, second: string) => {
    return contrastRatio(luminance(first), luminance(second));
};

const mixWithWhite = (color: string, weight: number) =>
    hexChannels(color).map((channel) => channel * weight + 255 * (1 - weight));

const contrastAtOpacity = (background: string, opacity: number) => {
    const foregroundChannels = hexChannels(INK);
    const backgroundChannels = hexChannels(background);
    const compositedChannels = backgroundChannels.map((channel, index) =>
        foregroundChannels[index]! * opacity + channel * (1 - opacity));
    return contrastRatio(luminanceOf(compositedChannels), luminance(background));
};

// Palette-surface text opacities from the scoped selectors in calendar.css.
const PALETTE_SURFACE_TEXT_OPACITIES = [0.77, 0.8, 1];
const MONTH_GRID_BORDER_OPACITY = 0.5;

describe('calendar color palettes', () => {
    test('matches the approved month and core colors', () => {
        expect(MONTH_PALETTES).toEqual([
            { colorway: 'Glacier Dawn', wash: '#F1F5FB', chips: '#D2E2F6', bigDay: '#AFCBF1', accent: '#97B8EA' },
            { colorway: 'Plum Blossom', wash: '#FDF0F3', chips: '#F9D3DD', bigDay: '#F3B3C6', accent: '#E99CB5' },
            { colorway: 'Fiddlehead Fern', wash: '#F1F8E2', chips: '#D4EDAD', bigDay: '#AFDD84', accent: '#93CC6E' },
            { colorway: 'Tulip Field', wash: '#FFF2DC', chips: '#FFD0A6', bigDay: '#FFA88B', accent: '#F7907D' },
            { colorway: 'Lavender Hills', wash: '#F5F0FC', chips: '#DFD1F6', bigDay: '#C7B2EF', accent: '#B49DE6' },
            { colorway: 'Lagoon Noon', wash: '#E8FAF8', chips: '#B8EEE7', bigDay: '#84DDD7', accent: '#66CCD1' },
            { colorway: 'Mango Sunset', wash: '#FFF3D9', chips: '#FFD68D', bigDay: '#FFB56E', accent: '#FF9D73' },
            { colorway: 'Sunflower Noon', wash: '#FFF7D3', chips: '#FFE67E', bigDay: '#FAD04B', accent: '#EDBE47' },
            { colorway: 'Rice Terrace', wash: '#FBF4D4', chips: '#EEDD91', bigDay: '#CAD47D', accent: '#A3C78C' },
            { colorway: 'Maple Ember', wash: '#FFEDDF', chips: '#FFC39A', bigDay: '#FB9D75', accent: '#F08868' },
            { colorway: 'Misty Pine', wash: '#EEF3EF', chips: '#D1E2D8', bigDay: '#AFCDBF', accent: '#96BCAD' },
            { colorway: 'Aurora Snow', wash: '#EDF7FF', chips: '#C2EAE5', bigDay: '#B8CBFF', accent: '#CBACF3' },
        ]);
        expect([INK, PAPER, FIREFLY, MORNING_FOG]).toEqual(['#1B1A2E', '#FBF4E6', '#FFE98F', '#E4ECF2']);
    });

    test('keeps every light palette color at least 4.5:1 against ink', () => {
        const lightColors = [
            ...MONTH_PALETTES.flatMap(({ wash, chips, bigDay, accent }) => [wash, chips, bigDay, accent]),
            FIREFLY,
            MORNING_FOG,
        ];
        expect(Math.min(...lightColors.map((color) => contrast(color, INK)))).toBeGreaterThanOrEqual(4.5);
    });

    test('keeps hover colors above 4.5:1 contrast', () => {
        const hoverFallbacks = [...MONTH_PALETTES.map(({ accent }) => accent), FIREFLY];
        const inkRatios = hoverFallbacks.map((color) =>
            contrastRatio(luminanceOf(mixWithWhite(color, 0.35)), luminance(INK)));
        expect(Math.min(...inkRatios)).toBeGreaterThanOrEqual(4.5);
        expect(contrast('#FFFFFF', '#3A3852')).toBeGreaterThanOrEqual(4.5);
    });

    test('keeps composited ink readable on palette surfaces at every used opacity', () => {
        const paletteSurfaces = [
            ...MONTH_PALETTES.flatMap(({ wash, chips, bigDay, accent }) => [wash, chips, bigDay, accent]),
            FIREFLY,
        ];
        const ratios = PALETTE_SURFACE_TEXT_OPACITIES.flatMap((opacity) =>
            paletteSurfaces.map((background) => contrastAtOpacity(background, opacity)));
        expect(Math.min(...ratios)).toBeGreaterThanOrEqual(4.5);
    });

    test('keeps web day-cell borders at least 3:1 on month washes and paper', () => {
        const borderSurfaces = [...MONTH_PALETTES.map(({ wash }) => wash), PAPER];
        borderSurfaces.forEach((background) => {
            expect(contrastAtOpacity(background, MONTH_GRID_BORDER_OPACITY)).toBeGreaterThanOrEqual(3);
        });
    });

    test('uses each month palette for its accent and hero colors', () => {
        MONTHS.forEach((month, index) => {
            const palette = MONTH_PALETTES[index]!;
            expect(month.colorway).toBe(palette.colorway);
            expect(month.wash).toBe(palette.wash);
            expect(month.chips).toBe(palette.chips);
            expect(month.color).toBe(palette.accent);
            expect(month.heroColors).toEqual([palette.bigDay, palette.accent, palette.chips]);
        });
    });
});
