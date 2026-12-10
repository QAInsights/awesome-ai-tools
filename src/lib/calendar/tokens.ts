import config from '../../../calendar.config.json';

export const INK = '#1B1A2E';
export const PAPER = '#FBF4E6';

/** Month colors in calendar order; every one keeps navy ink text above 4.5:1 contrast. */
export const MONTH_COLORS = [
    '#8EC5FF', '#FF7A59', '#7FD8BE', '#FFC83D', '#C9A7FF', '#FF9EC4',
    '#6FD3E8', '#FFB25B', '#F26D6D', '#9ED36A', '#B9B2FF', '#F2C040',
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

export interface MonthTheme {
    index: number; // 0-11
    slug: string;
    name: string;
    short: string;
    theme: string;
    intro: string;
    color: string;
    /** Background colors for big-day cards, used in turn. */
    heroColors: [string, string, string];
    sticker: string;
}

export const MONTHS: MonthTheme[] = SLUGS.map((slug, i) => {
    const name = new Date(Date.UTC(2000, i, 1)).toLocaleString('en-US', { month: 'long', timeZone: 'UTC' });
    return {
        index: i,
        slug,
        name,
        short: name.slice(0, 3),
        theme: config.month_themes[i] ?? '',
        intro: INTROS[i]!,
        color: MONTH_COLORS[i]!,
        heroColors: [MONTH_COLORS[i]!, MONTH_COLORS[(i + 3) % 12]!, MONTH_COLORS[(i + 6) % 12]!],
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
