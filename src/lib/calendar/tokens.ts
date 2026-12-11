import config from '../../../calendar.config.json';

export const INK = '#1B1A2E';
export const PAPER = '#FBF4E6';
export const FIREFLY = '#FFE98F';
export const MORNING_FOG = '#E4ECF2';
export const MONTH_PALETTES = [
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
] as const;

const SLUGS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'] as const;
const STICKERS = ['lightning-bolt', 'paper-plane', 'rocket', 'trophy', 'keyboard', 'camera', 'heart-hug', 'spiral', 'earth', 'sparkle', 'open-book', 'party-popper'] as const;
const INTROS = [
    'January is for the machines under the hood. Chips, data centers and supercomputers decide how big and how fast AI can grow.',
    'February is for sharing. Some labs keep their models behind a website; others hand over the model itself so anyone can download it, study it and run it on their own computer.',
    'March is for agents: AI that does not just answer, but clicks, types, plans and finishes a job for you.',
    'April is for report cards. Benchmarks and evals are the tests we give AI to see what it can really do.',
    'May is for builders. These are the tools that put AI into the hands of people who write software.',
    'June is for seeing and hearing. AI learns to work with pictures, voices, video and the devices in your pocket.',
    'July is for care. Laws, promises and research that try to keep AI safe and fair for everyone.',
    'August is for thinking it through. Reasoning models take their time, check their work and solve harder problems.',
    'September is for the world beyond Silicon Valley, with labs, governments and builders across Asia and every other region.',
    'October is for robots. AI steps off the screen and into arms, legs, wheels and homes.',
    'November is for the papers. Big ideas often start as a few pages that change how everyone else works.',
    'December is for looking back and looking ahead, with the year in review and forecasts named sources have published.',
] as const;

export const REGION_LABELS: Record<string, string> = {
    'North America': 'North America',
    Europe: 'Europe',
    'China and East Asia': 'China & East Asia',
    'India and South Asia': 'India & South Asia',
    'Middle East': 'Middle East',
    Africa: 'Africa',
    'Latin America': 'Latin America',
    Oceania: 'Oceania',
    Global: 'Global',
};

export const CATEGORY_LABELS: Record<string, string> = {
    conference: 'Conferences',
    'model-release': 'Model releases',
    'safety-policy': 'Safety & policy',
    research: 'Research',
    'chips-compute': 'Chips & compute',
    agents: 'Agents',
    'multimodal-devices': 'Devices & multimodal',
    robotics: 'Robotics',
    reasoning: 'Reasoning',
    company: 'Companies',
    'dev-tools': 'Dev tools',
    evals: 'Evals',
};

export const CATEGORY_COLORS: Record<string, string> = {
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
};

export interface MonthTheme {
    index: number; // 0-11
    slug: string;
    name: string;
    short: string;
    theme: string;
    intro: string;
    colorway: string;
    wash: string;
    chips: string;
    color: string;
    /** Background colors for big-day cards, used in turn. */
    heroColors: [string, string, string];
    sticker: string;
}

export const MONTHS: MonthTheme[] = SLUGS.map((slug, i) => {
    const name = new Date(Date.UTC(2000, i, 1)).toLocaleString('en-US', { month: 'long', timeZone: 'UTC' });
    const palette = MONTH_PALETTES[i]!;
    return {
        index: i,
        slug,
        name,
        short: name.slice(0, 3),
        theme: config.month_themes[i] ?? '',
        intro: INTROS[i]!,
        colorway: palette.colorway,
        wash: palette.wash,
        chips: palette.chips,
        color: palette.accent,
        heroColors: [palette.bigDay, palette.accent, palette.chips],
        sticker: STICKERS[i]!,
    };
});

export function monthBySlug(slug: string): MonthTheme | undefined {
    return MONTHS.find((m) => m.slug === slug);
}

export const PRINT_SIZES = {
    letter: { label: 'US Letter', page: 'letter landscape' },
    a4: { label: 'A4', page: 'A4 landscape' },
} as const;
