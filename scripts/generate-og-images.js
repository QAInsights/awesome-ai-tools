/**
 * Build-time OG image generator.
 *
 * Renders a 1200x630 PNG per tool (public/images/og/<slug>.png) so every
 * tool detail page can set a unique og:image — better social/chat CTR than
 * the shared generic card. Also regenerates only when missing or stale
 * (content hash), so rebuilds stay fast.
 *
 * Cards are designed to stay legible when shrunk to a ~320px thumbnail
 * (LinkedIn, Slack, iMessage): one large title, one large subtitle, no small print.
 *
 * Usage: bun scripts/generate-og-images.js
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'fs';
import { dirname, join } from 'path';
import { createHash } from 'crypto';
import satori from 'satori';
import sharp from 'sharp';
import { comparisonCounts, formatRefreshMonth, rankFacetTools, refreshMonth } from '../src/lib/best-facets.js';
import { getAlternativesPageTools, getTopPricingTools } from '../src/lib/compare.ts';
import { getCategoriesDetailed } from '../src/lib/tools.ts';
import { getCuratedStackSeeds } from '../src/lib/curated-stacks.ts';
import { workflowGuides } from '../src/data/workflow-guides.ts';
import calendarConfig from '../calendar.config.json';
import { NEWS_PAGE_SIZE, calendarBetsOg, calendarMonthOg, categoryPageOg, landingOgCards, newsPageOg, shipPageOg, stackExploreOg, toolPageOg, workflowGuideOg } from '../src/lib/page-og.ts';
import { endDateLabel, eventPageEvents, shortDate } from '../src/lib/calendar/event-pages.ts';
import { calendarCopy, eventLocation, historyDayCount } from '../src/lib/calendar/seo.ts';
import { EVENTS, YEAR } from '../src/lib/calendar/data.ts';
import { mascotSvg, predictionMascotSvg } from '../src/lib/calendar/mascot.ts';
import { dayDensity } from '../src/lib/calendar/visuals.ts';
import { MONTHS, monthBySlug } from '../src/lib/calendar/tokens.ts';

const ROOT = process.cwd();
const OUT_DIR = join(ROOT, 'public', 'images', 'og');
const BLOG_OUT_DIR = join(OUT_DIR, 'blog');
const TRENDING_OUT_DIR = join(OUT_DIR, 'trending');
const BEST_OUT_DIR = join(OUT_DIR, 'best');
const COMPARE_OUT_DIR = join(OUT_DIR, 'compare');
const SWITCH_OUT_DIR = join(OUT_DIR, 'switch');
const NEW_OUT_DIR = join(OUT_DIR, 'new');
const PAGE_OUT_DIR = join(OUT_DIR, 'pages');
const FONT_DIR = join(ROOT, 'assets', 'fonts');

const fonts = [
    { name: 'Inter', data: readFileSync(join(FONT_DIR, 'Inter-Regular.woff')), weight: 400, style: 'normal' },
    { name: 'Inter', data: readFileSync(join(FONT_DIR, 'Inter-SemiBold.woff')), weight: 600, style: 'normal' },
    { name: 'Inter', data: readFileSync(join(FONT_DIR, 'Inter-Bold.woff')), weight: 700, style: 'normal' },
];

const logoSvg = readFileSync(join(ROOT, 'public', 'images', 'dosa-ai-logo.svg'), 'utf-8');
const logoDataUri = `data:image/svg+xml;base64,${Buffer.from(logoSvg).toString('base64')}`;

function truncate(str, max) {
    const s = String(str ?? '').replace(/\s+/g, ' ').trim();
    return s.length <= max ? s : s.slice(0, max - 1).trimEnd() + '…';
}

// Bump to regenerate every card after a layout change.
const OG_DESIGN = 2;

function hash(str) {
    return createHash('sha1').update(String(OG_DESIGN) + str).digest('hex').slice(0, 10);
}


async function renderPng(tool) {
    return renderCardPng({
        label: tool.categoryShort,
        title: truncate(tool.enriched?.name ?? tool.name, 40),
        subtitle: truncate(tool.enriched?.company ?? tool.company, 40),
    });
}

/** Largest title size that keeps `title` to about two lines at 1200px wide. */
function titleSize(title) {
    const n = title.length;
    if (n <= 14) return 136;
    if (n <= 22) return 116;
    if (n <= 32) return 100;
    if (n <= 48) return 84;
    return 72;
}

function renderCard({ label, title, subtitle }) {
    return {
        type: 'div',
        props: {
            style: {
                width: '1200px', height: '630px', display: 'flex', flexDirection: 'column',
                justifyContent: 'space-between', padding: '64px 72px',
                background: 'linear-gradient(135deg, #050505 0%, #0d0b14 55%, #071114 100%)',
                fontFamily: 'Inter', color: '#fff',
            },
            children: [
                {
                    type: 'div',
                    props: {
                        style: { display: 'flex', alignItems: 'center', gap: '20px' },
                        children: [
                            { type: 'img', props: { src: logoDataUri, width: 64, height: 64, style: { borderRadius: '14px' } } },
                            { type: 'div', props: { style: { fontSize: '40px', fontWeight: 700, color: '#e5e5e5' }, children: 'ai.dosa.dev' } },
                            {
                                type: 'div',
                                props: {
                                    style: {
                                        marginLeft: 'auto', fontSize: '36px', fontWeight: 700, color: '#c4b5fd',
                                        border: '3px solid #4c4370', borderRadius: '999px', padding: '8px 30px',
                                    },
                                    children: label,
                                },
                            },
                        ],
                    },
                },
                {
                    type: 'div',
                    props: {
                        style: { display: 'flex', fontSize: `${titleSize(title)}px`, fontWeight: 700, lineHeight: 1.05, letterSpacing: '-0.03em' },
                        children: title,
                    },
                },
                { type: 'div', props: { style: { display: 'flex', fontSize: '48px', fontWeight: 600, color: '#67e8f9' }, children: subtitle } },
            ],
        },
    };
}

async function renderCardPng(options) {
    const svg = await satori(renderCard(options), { width: 1200, height: 630, fonts });
    return sharp(Buffer.from(svg)).png({ quality: 85 }).toBuffer();
}

async function renderCalendarEventCard(event, theme, mascot) {
    const title = calendarCopy(event.title);
    const start = event.date;
    const end = event.end_date ?? start;
    const dateRange = end === start ? shortDate(start) : `${shortDate(start)} to ${endDateLabel(start, end)}`;
    const entityLocation = [calendarCopy(event.entity), eventLocation(event)].filter(Boolean).join(' · ');
    const mascotDataUri = `data:image/svg+xml;base64,${Buffer.from(mascot).toString('base64')}`;
    const card = {
        type: 'div',
        props: {
            style: {
                width: '1200px', height: '630px', display: 'flex', flexDirection: 'column',
                justifyContent: 'space-between', padding: '44px 64px 48px',
                borderTop: `18px solid ${theme.color}`, background: theme.wash,
                fontFamily: 'Inter', color: '#1B1A2E',
            },
            children: [
                { type: 'div', props: { style: { fontSize: '34px', fontWeight: 700 }, children: `Agentic Calendar ${YEAR}` } },
                {
                    type: 'div',
                    props: {
                        style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', flex: 1, gap: '44px', minHeight: 0 },
                        children: [
                            {
                                type: 'div',
                                props: {
                                    style: { display: 'flex', flexDirection: 'column', justifyContent: 'center', flex: 1, gap: '20px', minWidth: 0 },
                                    children: [
                                        { type: 'div', props: { style: { display: 'flex', fontSize: '38px', fontWeight: 600 }, children: dateRange } },
                                        { type: 'div', props: { style: { display: 'flex', fontSize: `${titleSize(title)}px`, fontWeight: 700, lineHeight: 1.02, letterSpacing: '-0.03em' }, children: title } },
                                    ],
                                },
                            },
                            { type: 'img', props: { src: mascotDataUri, width: 220, height: 220, style: { border: '2px solid #1B1A2E', borderRadius: '22%' } } },
                        ],
                    },
                },
                { type: 'div', props: { style: { display: 'flex', fontSize: '30px', fontWeight: 600 }, children: entityLocation } },
            ],
        },
    };
    const svg = await satori(card, { width: 1200, height: 630, fonts });
    return sharp(Buffer.from(svg)).png({ quality: 85 }).toBuffer();
}

function mixColorWithWhite(color, percent) {
    const amount = percent / 100;
    const hex = color.replace('#', '');
    const channels = [0, 2, 4].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16));
    return `#${channels.map((channel) => Math.round(255 + (channel - 255) * amount).toString(16).padStart(2, '0')).join('')}`;
}

async function renderCalendarYearCard(density, dated, history) {
    const gap = 3;
    const monthBlocks = MONTHS.map((theme) => {
        const days = density.filter((day) => day.month === theme.index + 1);
        const firstColumn = Math.min(...days.map((day) => day.column));
        const weeks = Math.max(...days.map((day) => day.column)) - firstColumn + 1;
        return { theme, days, firstColumn, weeks };
    });
    const totalWeeks = monthBlocks.reduce((sum, month) => sum + month.weeks, 0);
    const innerWidth = 1200 - 64 * 2;
    const cellSize = (innerWidth - gap * (totalWeeks - 1)) / totalWeeks;
    const intensity = [0, 35, 60, 85, 100];
    const months = monthBlocks.map(({ theme, days, firstColumn, weeks }) => {
        const cellsByPosition = new Map(days.map((day) => [`${day.column - firstColumn}:${day.weekday}`, day]));
        const weekColumns = Array.from({ length: weeks }, (_, week) => ({
            type: 'div',
            props: {
                style: { display: 'flex', flexDirection: 'column', gap: `${gap}px`, flexShrink: 0 },
                children: Array.from({ length: 7 }, (_, weekday) => {
                    const day = cellsByPosition.get(`${week}:${weekday}`);
                    const level = Math.min(day?.count ?? 0, 4);
                    const background = !day
                        ? 'transparent'
                        : level === 0
                            ? '#FFFFFF'
                            : mixColorWithWhite(theme.color, intensity[level]);
                    const border = day && level === 0
                        ? '1px solid #1B1A2E1F'
                        : '1px solid transparent';
                    return {
                        type: 'div',
                        props: {
                            style: {
                                width: `${cellSize}px`,
                                height: `${cellSize}px`,
                                flexShrink: 0,
                                boxSizing: 'border-box',
                                borderRadius: '2px',
                                background,
                                border,
                            },
                        },
                    };
                }),
            },
        }));
        const monthWidth = weeks * cellSize + gap * (weeks - 1);
        return {
            type: 'div',
            props: {
                style: {
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '8px',
                    width: `${monthWidth}px`,
                    flexShrink: 0,
                },
                children: [
                    {
                        type: 'div',
                        props: {
                            style: {
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                width: '100%',
                                height: '20px',
                                fontSize: '16px',
                                fontWeight: 600,
                            },
                            children: theme.short,
                        },
                    },
                    {
                        type: 'div',
                        props: { style: { display: 'flex', gap: `${gap}px` }, children: weekColumns },
                    },
                ],
            },
        };
    });
    const card = {
        type: 'div',
        props: {
            style: {
                width: '1200px',
                height: '630px',
                display: 'flex',
                flexDirection: 'column',
                background: '#FBF3E4',
                color: '#1B1A2E',
                fontFamily: 'Inter',
            },
            children: [
                {
                    type: 'div',
                    props: {
                        style: { display: 'flex', height: '18px', flexShrink: 0 },
                        children: MONTHS.map((month) => ({
                            type: 'div',
                            props: { style: { flex: 1, background: month.color } },
                        })),
                    },
                },
                {
                    type: 'div',
                    props: {
                        style: {
                            display: 'flex',
                            flex: 1,
                            minHeight: 0,
                            flexDirection: 'column',
                            justifyContent: 'space-between',
                            padding: '26px 64px',
                            boxSizing: 'border-box',
                        },
                        children: [
                            {
                                type: 'div',
                                props: {
                                    style: {
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        fontSize: '24px',
                                        fontWeight: 600,
                                        whiteSpace: 'nowrap',
                                    },
                                    children: [
                                        { type: 'div', props: { children: 'ai.dosa.dev' } },
                                        { type: 'div', props: { children: `${dated} dated events · ${history} days of AI history` } },
                                    ],
                                },
                            },
                            {
                                type: 'div',
                                props: {
                                    style: { display: 'flex', flexDirection: 'column', gap: '8px' },
                                    children: [
                                        {
                                            type: 'div',
                                            props: {
                                                style: {
                                                    display: 'flex',
                                                    fontSize: '84px',
                                                    fontWeight: 700,
                                                    lineHeight: 1.02,
                                                    letterSpacing: '-0.03em',
                                                },
                                                children: `Agentic Calendar ${YEAR}`,
                                            },
                                        },
                                        {
                                            type: 'div',
                                            props: {
                                                style: { display: 'flex', fontSize: '30px', lineHeight: 1.2 },
                                                children: `Every AI launch, conference and deadline of ${YEAR}, month by month.`,
                                            },
                                        },
                                    ],
                                },
                            },
                            { type: 'div', props: { style: { display: 'flex', gap: `${gap}px` }, children: months } },
                            {
                                type: 'div',
                                props: { style: { display: 'flex', fontSize: '20px', fontWeight: 600 }, children: `ai.dosa.dev/calendar/${YEAR}` },
                            },
                        ],
                    },
                },
            ],
        },
    };
    const svg = await satori(card, { width: 1200, height: 630, fonts });
    return sharp(Buffer.from(svg)).png({ quality: 85 }).toBuffer();
}

async function renderCalendarBetsCard(events) {
    const cards = events.map((event) => {
        const mascot = `data:image/svg+xml;base64,${Buffer.from(predictionMascotSvg(event.id, 116)).toString('base64')}`;
        return {
            type: 'div',
            props: {
                style: {
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '110px',
                    height: '110px',
                    border: '2px solid #1B1A2E',
                    borderRadius: '24px',
                    background: '#FFFDF8',
                },
                children: [{ type: 'img', props: { src: mascot, width: 82, height: 82 } }],
            },
        };
    });
    const card = {
        type: 'div',
        props: {
            style: {
                width: '1200px',
                height: '630px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                padding: '42px 64px 36px',
                boxSizing: 'border-box',
                borderTop: '18px solid #FFCB45',
                background: '#FBF4E6',
                color: '#1B1A2E',
                fontFamily: 'Inter',
            },
            children: [
                { type: 'div', props: { style: { display: 'flex', fontSize: '28px', fontWeight: 700 }, children: `Agentic Calendar ${YEAR} · ai.dosa.dev` } },
                { type: 'div', props: { style: { display: 'flex', fontSize: '68px', fontWeight: 700, lineHeight: 1.05, letterSpacing: '-0.03em' }, children: `What are your ${YEAR} AI bets?` } },
                {
                    type: 'div',
                    props: {
                        style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 34px' },
                        children: cards,
                    },
                },
                { type: 'div', props: { style: { display: 'flex', fontSize: '25px', fontWeight: 600 }, children: `Nine forecasts · ai.dosa.dev/calendar/${YEAR}/bets` } },
            ],
        },
    };
    const svg = await satori(card, { width: 1200, height: 630, fonts });
    return sharp(Buffer.from(svg)).png({ quality: 85 }).toBuffer();
}

function parseFrontmatter(src) {
    const body = src.match(/^---\s*\n([\s\S]*?)\n---/);
    const frontmatter = body?.[1] ?? '';
    const value = (name) => {
        const match = frontmatter.match(new RegExp(`^${name}:\\s*(.*?)\\s*$`, 'm'));
        if (!match) return '';
        return match[1].replace(/^["']|["']$/g, '');
    };
    const tags = (frontmatter.match(/^tags:\s*\[([^\]]*)\]/m)?.[1] ?? '')
        .split(',')
        .map(tag => tag.trim().replace(/^["']|["']$/g, ''))
        .filter(Boolean);
    return {
        title: value('title'),
        description: value('description'),
        pubDate: value('pubDate'),
        tags,
        draft: value('draft').toLowerCase() === 'true',
    };
}

function formatPostDate(isoDate) {
    const date = new Date(`${isoDate}T00:00:00Z`);
    return Number.isNaN(date.getTime()) ? isoDate : date.toLocaleDateString('en-US', {
        year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC',
    });
}

function loadBlogPosts() {
    const blogDir = join(ROOT, 'src', 'content', 'blog');
    return readdirSync(blogDir)
        .filter(file => file.endsWith('.mdx'))
        .map(file => ({ id: file.replace(/\.mdx$/, ''), ...parseFrontmatter(readFileSync(join(blogDir, file), 'utf-8')) }))
        .filter(post => !post.draft);
}

function formatWeekTitle(week) {
    const [year, number] = week.split('-w');
    return `Week ${Number(number)}, ${year}`;
}

function formatWeekSpan(snapshot) {
    const start = new Date(snapshot.start);
    const last = new Date(Date.parse(snapshot.end) - 86_400_000);
    if (Number.isNaN(start.getTime()) || Number.isNaN(last.getTime())) return '';
    const day = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
    return `${day(start)} to ${day(last)}, ${last.getUTCFullYear()}`;
}

function loadTrendingSnapshots() {
    try {
        const snapshots = JSON.parse(readFileSync(join(ROOT, 'data', 'trending', 'snapshots.json'), 'utf-8'));
        return Array.isArray(snapshots) ? snapshots.filter(s => /^\d{4}-w\d{2}$/.test(s?.week ?? '') && Array.isArray(s.entries)) : [];
    } catch {
        return [];
    }
}

async function generatePageCards(posts) {
    const newsPageCount = Math.ceil(posts.filter(post => post.tags.includes('news')).length / NEWS_PAGE_SIZE);
    const cards = [
        ...Object.values(landingOgCards),
        ...getAlternativesPageTools().map(tool => toolPageOg(tool.slug, tool.enriched?.name ?? tool.name, 'alternatives')),
        ...getTopPricingTools().map(tool => toolPageOg(tool.slug, tool.enriched?.name ?? tool.name, 'pricing')),
        ...getCategoriesDetailed().map(category => categoryPageOg(category.slug, category.name, category.tools.length)),
        ...getCuratedStackSeeds().map(stack => stackExploreOg(stack.slug, stack.title)),
        ...workflowGuides.map(guide => workflowGuideOg(guide.slug, guide.title)),
        ...calendarConfig.published_months.flatMap(slug => {
            const theme = monthBySlug(slug);
            return theme ? [calendarMonthOg(theme, calendarConfig.year)] : [];
        }),
        ...Array.from({ length: newsPageCount }, (_, index) => newsPageOg(index + 1)),
        shipPageOg(10),
        shipPageOg(50),
    ];
    const start = performance.now();
    let written = 0;
    for (const { key, label, title, subtitle } of cards) {
        const options = { label, title: truncate(title, 65), subtitle: truncate(subtitle, 42) };
        const contentKey = hash(JSON.stringify(options));
        const outPath = join(PAGE_OUT_DIR, `${key}.png`);
        const hashPath = join(PAGE_OUT_DIR, `${key}.hash`);
        if (existsSync(outPath) && existsSync(hashPath) && readFileSync(hashPath, 'utf-8') === contentKey) continue;

        mkdirSync(dirname(outPath), { recursive: true });
        writeFileSync(outPath, await renderCardPng(options));
        writeFileSync(hashPath, contentKey);
        written++;
    }
    console.log(`OG page cards: ${written} generated, ${cards.length - written} up-to-date in ${((performance.now() - start) / 1000).toFixed(2)}s`);

    const publishedMonths = new Set(calendarConfig.published_months);
    const eventCards = eventPageEvents(EVENTS, YEAR).flatMap((event) => {
        const monthNumber = Number(event.date.slice(5, 7));
        const theme = MONTHS[monthNumber - 1];
        return theme && publishedMonths.has(theme.slug) ? [{ event, theme }] : [];
    });
    let eventWritten = 0;
    for (const { event, theme } of eventCards) {
        const key = `calendar/${YEAR}/events/${event.id}`;
        const mascot = mascotSvg(event.entity, 220);
        const contentKey = hash(JSON.stringify(['calendar-event-v1', event, theme.color, theme.wash, eventLocation(event), mascot]));
        const outPath = join(PAGE_OUT_DIR, `${key}.png`);
        const hashPath = join(PAGE_OUT_DIR, `${key}.hash`);
        if (existsSync(outPath) && existsSync(hashPath) && readFileSync(hashPath, 'utf-8') === contentKey) continue;
        mkdirSync(dirname(outPath), { recursive: true });
        writeFileSync(outPath, await renderCalendarEventCard(event, theme, mascot));
        writeFileSync(hashPath, contentKey);
        eventWritten++;
    }
    console.log(`OG calendar event cards: ${eventWritten} generated, ${eventCards.length - eventWritten} up-to-date`);

    const density = dayDensity(EVENTS, YEAR);
    const dated = eventPageEvents(EVENTS, YEAR).length;
    const history = historyDayCount(EVENTS);
    const key = `calendar/${YEAR}`;
    const contentKey = hash(JSON.stringify([
        'calendar-year-v1',
        density.map((day) => day.count),
        MONTHS.map((month) => month.color),
        dated,
        history,
    ]));
    const outPath = join(PAGE_OUT_DIR, `${key}.png`);
    const hashPath = join(PAGE_OUT_DIR, `${key}.hash`);
    const upToDate = existsSync(outPath) && existsSync(hashPath) && readFileSync(hashPath, 'utf-8') === contentKey;
    if (!upToDate) {
        mkdirSync(dirname(outPath), { recursive: true });
        writeFileSync(outPath, await renderCalendarYearCard(density, dated, history));
        writeFileSync(hashPath, contentKey);
    }
    console.log(`OG calendar year card: ${upToDate ? '0 generated, up-to-date' : '1 generated'}`);

    const betsOg = calendarBetsOg(YEAR);
    const predictions = EVENTS.filter(event => event.confidence === 'prediction');
    const betsKey = hash(JSON.stringify([
        'calendar-bets-v2',
        betsOg,
        predictions.map(event => [event, predictionMascotSvg(event.id, 116)]),
    ]));
    const betsOutPath = join(PAGE_OUT_DIR, `${betsOg.key}.png`);
    const betsHashPath = join(PAGE_OUT_DIR, `${betsOg.key}.hash`);
    const betsUpToDate = existsSync(betsOutPath) && existsSync(betsHashPath) && readFileSync(betsHashPath, 'utf-8') === betsKey;
    if (!betsUpToDate) {
        mkdirSync(dirname(betsOutPath), { recursive: true });
        writeFileSync(betsOutPath, await renderCalendarBetsCard(predictions));
        writeFileSync(betsHashPath, betsKey);
    }
    console.log(`OG calendar bets card: ${betsUpToDate ? '0 generated, up-to-date' : '1 generated'}`);
}

async function main() {
    // Load tools via the same README parser the site uses (keeps slugs in sync)
    const readme = readFileSync(join(ROOT, 'README.md'), 'utf-8');
    const { parseMarkdown, getShortCategory } = await import('../js/parser.js');
    let tools = parseMarkdown(readme).map(t => ({ ...t, categoryShort: getShortCategory(t.category) }));

    let enrichedMap = new Map();
    try {
        const enriched = JSON.parse(readFileSync(join(ROOT, 'public', 'data', 'enriched-tools.json'), 'utf-8'));
        enrichedMap = new Map(enriched.map(t => [t.slug, t]));
    } catch { /* enrichment optional */ }

    tools = tools.map(t => ({ ...t, enriched: enrichedMap.get(t.slug) ?? null }));

    mkdirSync(OUT_DIR, { recursive: true });
    mkdirSync(BLOG_OUT_DIR, { recursive: true });
    mkdirSync(TRENDING_OUT_DIR, { recursive: true });
    mkdirSync(BEST_OUT_DIR, { recursive: true });
    mkdirSync(COMPARE_OUT_DIR, { recursive: true });
    mkdirSync(SWITCH_OUT_DIR, { recursive: true });
    mkdirSync(NEW_OUT_DIR, { recursive: true });

    let written = 0, skipped = 0, blogWritten = 0, blogSkipped = 0;
    for (const tool of tools) {
        const contentKey = hash(JSON.stringify([tool.name, tool.company, tool.notes, tool.enriched?.description, tool.enriched?.name, tool.enriched?.company, tool.categoryShort]));
        const outPath = join(OUT_DIR, `${tool.slug}.png`);
        const hashPath = join(OUT_DIR, `${tool.slug}.hash`);

        if (existsSync(outPath) && existsSync(hashPath) && readFileSync(hashPath, 'utf-8') === contentKey) {
            skipped++;
            continue;
        }

        const png = await renderPng(tool);
        writeFileSync(outPath, png);
        writeFileSync(hashPath, contentKey);
        written++;
    }

    const posts = loadBlogPosts();
    for (const post of posts) {
        const contentKey = hash(JSON.stringify([post.title, post.description, post.pubDate, post.tags]));
        const outPath = join(BLOG_OUT_DIR, `${post.id}.png`);
        const hashPath = join(BLOG_OUT_DIR, `${post.id}.hash`);
        if (existsSync(outPath) && existsSync(hashPath) && readFileSync(hashPath, 'utf-8') === contentKey) {
            blogSkipped++;
            continue;
        }
        const png = await renderCardPng({
            label: post.tags.includes('news') ? 'Today in AI' : 'Blog',
            title: truncate(post.title, 70),
            subtitle: formatPostDate(post.pubDate),
        });
        writeFileSync(outPath, png);
        writeFileSync(hashPath, contentKey);
        blogWritten++;
    }

    const snapshots = loadTrendingSnapshots();
    let trendingWritten = 0, trendingSkipped = 0;
    for (const snapshot of snapshots) {
        const top = snapshot.entries.slice(0, 3);
        const contentKey = hash(JSON.stringify([snapshot.week, top.map(e => [e.name, e.score])]));
        const outPath = join(TRENDING_OUT_DIR, `${snapshot.week}.png`);
        const hashPath = join(TRENDING_OUT_DIR, `${snapshot.week}.hash`);
        if (existsSync(outPath) && existsSync(hashPath) && readFileSync(hashPath, 'utf-8') === contentKey) {
            trendingSkipped++;
            continue;
        }
        const png = await renderCardPng({
            label: 'Trending',
            title: 'Trending AI coding tools',
            subtitle: truncate([formatWeekTitle(snapshot.week), top[0] && `#1 ${top[0].name}`].filter(Boolean).join(' · '), 42),
        });
        writeFileSync(outPath, png);
        writeFileSync(hashPath, contentKey);
        trendingWritten++;
    }

    const facets = JSON.parse(readFileSync(join(ROOT, 'data', 'best-facets.json'), 'utf-8'));
    const comparisons = JSON.parse(readFileSync(join(ROOT, 'data', 'comparisons.json'), 'utf-8'));
    const popularity = comparisonCounts(comparisons);
    const month = formatRefreshMonth(refreshMonth());
    let bestWritten = 0, bestSkipped = 0;
    for (const facet of facets) {
        const top = rankFacetTools(facet, tools, popularity, 1).map(t => t.enriched?.name ?? t.name);
        const contentKey = hash(JSON.stringify([facet.title, month, top]));
        const outPath = join(BEST_OUT_DIR, `${facet.slug}.png`);
        const hashPath = join(BEST_OUT_DIR, `${facet.slug}.hash`);
        if (existsSync(outPath) && existsSync(hashPath) && readFileSync(hashPath, 'utf-8') === contentKey) {
            bestSkipped++;
            continue;
        }
        const png = await renderCardPng({
            label: 'Best of',
            title: truncate(facet.title.replace(/\s*\(.*\)\s*$/, ''), 60),
            subtitle: truncate([top[0] && `#1 ${top[0]}`, month].filter(Boolean).join(' · '), 42),
        });
        writeFileSync(outPath, png);
        writeFileSync(hashPath, contentKey);
        bestWritten++;
    }

    const toolBySlug = new Map(tools.map(t => [t.slug, t]));
    let compareWritten = 0, compareSkipped = 0;
    for (const c of comparisons) {
        const pair = [toolBySlug.get(c.a), toolBySlug.get(c.b)];
        if (!pair[0] || !pair[1]) continue;
        const rows = pair.map(t => ({ name: t.name, company: t.company, pricing: t.enriched?.pricing ?? '' }));
        const contentKey = hash(JSON.stringify([c.slug, c.group, rows]));
        const outPath = join(COMPARE_OUT_DIR, `${c.slug}.png`);
        const hashPath = join(COMPARE_OUT_DIR, `${c.slug}.hash`);
        if (existsSync(outPath) && existsSync(hashPath) && readFileSync(hashPath, 'utf-8') === contentKey) {
            compareSkipped++;
            continue;
        }
        const png = await renderCardPng({
            label: 'Compare',
            title: truncate(`${rows[0].name} vs ${rows[1].name}`, 48),
            subtitle: truncate(c.group, 42),
        });
        writeFileSync(outPath, png);
        writeFileSync(hashPath, contentKey);
        compareWritten++;
    }

    const switchGuides = JSON.parse(readFileSync(join(ROOT, 'data', 'switch-guides.json'), 'utf-8'));
    let switchWritten = 0, switchSkipped = 0;
    for (const g of switchGuides) {
        const pair = [toolBySlug.get(g.from), toolBySlug.get(g.to)];
        if (!pair[0] || !pair[1]) continue;
        const contentKey = hash(JSON.stringify([g.slug, g.group, pair.map(t => t.name)]));
        const outPath = join(SWITCH_OUT_DIR, `${g.slug}.png`);
        const hashPath = join(SWITCH_OUT_DIR, `${g.slug}.hash`);
        if (existsSync(outPath) && existsSync(hashPath) && readFileSync(hashPath, 'utf-8') === contentKey) {
            switchSkipped++;
            continue;
        }
        const png = await renderCardPng({
            label: 'Switch',
            title: truncate(`${pair[0].name} → ${pair[1].name}`, 48),
            subtitle: truncate(g.group, 42),
        });
        writeFileSync(outPath, png);
        writeFileSync(hashPath, contentKey);
        switchWritten++;
    }

    // One share card per drop day (/new/<date>): count + tool names.
    let newWritten = 0, newSkipped = 0;
    const slugDates = JSON.parse(readFileSync(join(ROOT, 'data', 'slugs.json'), 'utf-8'));
    let removedSlugs = [];
    try {
        removedSlugs = JSON.parse(readFileSync(join(ROOT, 'data', 'removed-slugs.json'), 'utf-8'));
    } catch { /* no removed file yet */ }
    const dropsByDate = new Map();
    for (const entry of [...slugDates, ...(Array.isArray(removedSlugs) ? removedSlugs : [])]) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(entry?.addedAt ?? '')) continue;
        const list = dropsByDate.get(entry.addedAt) ?? [];
        list.push(entry.name);
        dropsByDate.set(entry.addedAt, list);
    }
    for (const [date, names] of dropsByDate) {
        const title = `${names.length} new AI coding ${names.length === 1 ? 'tool' : 'tools'}`;
        const contentKey = hash(JSON.stringify([date, names]));
        const outPath = join(NEW_OUT_DIR, `${date}.png`);
        const hashPath = join(NEW_OUT_DIR, `${date}.hash`);
        if (existsSync(outPath) && existsSync(hashPath) && readFileSync(hashPath, 'utf-8') === contentKey) {
            newSkipped++;
            continue;
        }
        const png = await renderCardPng({
            label: 'Fresh drops',
            title: truncate(title, 48),
            subtitle: truncate([formatPostDate(date), names.join(', ')].filter(Boolean).join(' · '), 42),
        });
        writeFileSync(outPath, png);
        writeFileSync(hashPath, contentKey);
        newWritten++;
    }

    console.log(`OG images: ${written} generated, ${skipped} up-to-date (${tools.length} tools); ${blogWritten} blog posts generated, ${blogSkipped} up-to-date (${posts.length} posts total); ${trendingWritten} trending weeks generated, ${trendingSkipped} up-to-date; ${bestWritten} best-of pages generated, ${bestSkipped} up-to-date; ${compareWritten} comparisons generated, ${compareSkipped} up-to-date; ${switchWritten} switch guides generated, ${switchSkipped} up-to-date; ${newWritten} drop days generated, ${newSkipped} up-to-date`);
    await generatePageCards(posts);
}

main().catch(err => { console.error('OG image generation failed:', err); process.exit(1); });
