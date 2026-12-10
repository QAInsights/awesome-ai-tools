import { buildBreadcrumbList } from '../seo-jsonld';
import { CONFIDENCE_LABEL, DATA_AS_OF, type CalendarEvent, type MonthView } from './data';
import { MONTHS, type MonthTheme } from './tokens';

const SITE = 'https://ai.dosa.dev';
const SOURCE_NOTE = 'Every entry links its source.';

export interface MonthSeo {
    title: string;
    description: string;
    canonical: string;
    markdownUrl: string;
}

export interface MonthSummaryEvent {
    event: CalendarEvent;
    dateLabel: string;
    startDate: string;
    endDate?: string;
    location?: string;
}

export interface MonthSummary {
    opening: string;
    events: MonthSummaryEvent[];
    anniversaries: { event: CalendarEvent; year: number }[];
}

export interface MonthFaqItem {
    question: string;
    answer: string;
}

export function calendarCopy(value: string): string {
    return value.replace(/\u2014/g, ':').replace(/\s+/g, ' ').trim();
}

function monthDay(iso: string): string {
    const month = new Date(`${iso}T00:00:00Z`).toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
    return `${month} ${Number(iso.slice(8, 10))}`;
}

function rangeLabel(event: CalendarEvent): string {
    if (!event.date) return 'date to be announced';
    if (!event.end_date || event.end_date === event.date) return monthDay(event.date);
    const startMonth = event.date.slice(5, 7);
    const endMonth = event.end_date.slice(5, 7);
    const end = startMonth === endMonth
        ? String(Number(event.end_date.slice(8, 10)))
        : monthDay(event.end_date);
    return `${monthDay(event.date)} to ${end}`;
}

function eventLocation(event: CalendarEvent): string | undefined {
    const location = event.location?.trim();
    return location ? calendarCopy(location) : undefined;
}

function eventLocationForCopy(event: CalendarEvent): string | undefined {
    const location = eventLocation(event);
    if (!location) return undefined;
    const city = location.split(',')[0]!.trim();
    return calendarCopy(event.title).toLowerCase().includes(city.toLowerCase()) ? undefined : location;
}

export function monthSummary(view: MonthView, theme: MonthTheme, year: number): MonthSummary {
    const events = view.strips.map(({ event }) => ({
        event,
        dateLabel: rangeLabel(event),
        startDate: event.date!,
        ...(event.end_date && event.end_date !== event.date ? { endDate: event.end_date } : {}),
        ...(eventLocationForCopy(event) ? { location: eventLocationForCopy(event) } : {}),
    }));
    const historical = view.entries
        .filter(({ event }) => event.confidence === 'historical')
        .map(({ event }) => event);
    const heroes = historical.filter((event) => event.tier === 'hero');
    const anniversaries = (heroes.length ? heroes : historical)
        .slice(0, 3)
        .flatMap((event) => event.date ? [{ event, year: Number(event.date.slice(0, 4)) }] : []);

    return { opening: `In ${theme.name} ${year}:`, events, anniversaries };
}

export function monthSummaryText(view: MonthView, theme: MonthTheme, year: number): string {
    const summary = monthSummary(view, theme, year);
    const events = summary.events.length
        ? summary.events.map(({ event, dateLabel, location }) =>
            `${calendarCopy(event.title)} (${dateLabel}${location ? `, ${location}` : ''})`).join('; ')
        : 'No dated AI events are listed';
    const anniversaries = summary.anniversaries.length
        ? ` Anniversaries include ${summary.anniversaries.map(({ event, year: originalYear }) =>
            `${calendarCopy(event.title)} (${originalYear})`).join(', ')}`
        : ' No AI anniversaries are listed';
    return `${summary.opening} ${events}.${anniversaries}.`;
}

function descriptionFor(view: MonthView, theme: MonthTheme, year: number): string {
    const prefix = `${theme.name} ${year} AI calendar:`;
    const events = view.strips
        .map(({ event }) => calendarCopy(event.title).replace(/\s+in\s+[^,]+$/i, '').trim())
        .sort((a, b) => a.localeCompare(b));
    const tierOrder = { hero: 0, standard: 1, minor: 2 } as const;
    const anniversaries = view.entries
        .filter(({ event }) => event.confidence === 'historical')
        .sort((a, b) =>
            tierOrder[a.event.tier] - tierOrder[b.event.tier]
            || Number(b.event.open_weights === true) - Number(a.event.open_weights === true)
            || a.day - b.day,
        )
        .slice(0, 3)
        .map(({ event }) => calendarCopy(event.model?.trim() || event.title));
    let eventCount = events.length;
    let anniversaryCount = anniversaries.length;
    const fallback = `${theme.name} ${year} AI calendar: sourced AI events and anniversaries. ${SOURCE_NOTE}`;

    if (!eventCount && !anniversaryCount) return fallback;

    const joinNames = (names: string[]) => names.length < 3
        ? names.join(' and ')
        : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

    while (true) {
        const eventNames = joinNames(events.slice(0, eventCount));
        const anniversaryNames = anniversaryCount
            ? `anniversaries of ${joinNames(anniversaries.slice(0, anniversaryCount))}`
            : '';
        const detail = eventNames && anniversaryNames
            ? `${eventNames}, plus ${anniversaryNames}`
            : eventNames || anniversaryNames;
        const description = `${prefix} ${detail}. ${SOURCE_NOTE}`;
        if (description.length <= 155) return description;
        if (anniversaryCount > 1) anniversaryCount--;
        else if (eventCount > 1) eventCount--;
        else return fallback;
    }
}

export function monthSeo(view: MonthView, theme: MonthTheme, year: number): MonthSeo {
    const canonical = `${SITE}/calendar/${year}/${theme.slug}`;
    return {
        title: `${theme.name} ${year} AI Calendar: Events and AI History | ai.dosa.dev`,
        description: descriptionFor(view, theme, year),
        canonical,
        markdownUrl: `${canonical}.md`,
    };
}

export function monthFaq(view: MonthView, theme: MonthTheme, year: number): MonthFaqItem[] {
    const datedEvents = view.strips.map(({ event }) => {
        const location = eventLocationForCopy(event);
        return `${calendarCopy(event.title)} (${rangeLabel(event)}${location ? `, ${location}` : ''})`;
    });
    const anniversaries = view.entries
        .filter(({ event }) => event.confidence === 'historical')
        .map(({ event }) => `${calendarCopy(event.title)} (${event.date?.slice(0, 4)})`);
    const openWeights = view.entries
        .filter(({ event }) => event.open_weights === true && event.license)
        .map(({ event }) => `${calendarCopy(event.title)} (${calendarCopy(event.license!)})`);

    return [
        {
            question: `What AI events happen in ${theme.name} ${year}?`,
            answer: datedEvents.length
                ? `In ${theme.name} ${year}: ${datedEvents.join('; ')}.`
                : `No dated AI events are listed for ${theme.name} ${year}.`,
        },
        {
            question: `Which AI anniversaries fall in ${theme.name}?`,
            answer: anniversaries.length
                ? `${theme.name} anniversaries include ${anniversaries.join('; ')}.`
                : `No AI anniversaries are listed for ${theme.name}.`,
        },
        {
            question: 'Which open-weight AI models are on this page?',
            answer: openWeights.length
                ? `Open-weight entries with a listed license include ${openWeights.join('; ')}.`
                : 'No open-weight AI models with a listed license appear on this page.',
        },
        {
            question: 'How are these dates checked?',
            answer: `Dates are checked against primary sources.\nHistorical: Events from earlier years.\nConfirmed: The organizer has confirmed the date.\nAnnounced: A published date that may move.\nExpected: A recurring event without a published date.\nPrediction: A forecast from a named source, not pinned to a date.\nData as of ${DATA_AS_OF}.`,
        },
    ].map(({ question, answer }) => ({
        question: calendarCopy(question),
        answer: answer.replace(/\u2014/g, ':').trim(),
    }));
}

function schemaItem(event: CalendarEvent): Record<string, unknown> | undefined {
    if (event.confidence === 'historical' && event.date) {
        const organization = { '@type': 'Organization', name: event.entity };
        return {
            '@type': 'CreativeWork',
            name: calendarCopy(event.title),
            description: calendarCopy(event.summary),
            datePublished: event.date,
            url: event.source_url,
            author: { ...organization, name: calendarCopy(event.entity) },
            publisher: { ...organization, name: calendarCopy(event.entity) },
        };
    }
    if (!event.date || event.confidence === 'prediction') return undefined;

    const location = eventLocation(event);
    return {
        '@type': 'Event',
        name: calendarCopy(event.title),
        description: calendarCopy(event.summary),
        startDate: event.date,
        ...(event.end_date ? { endDate: event.end_date } : {}),
        eventStatus: 'https://schema.org/EventScheduled',
        ...(location ? {
            eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
            location: { '@type': 'Place', name: location },
        } : {}),
        organizer: { '@type': 'Organization', name: calendarCopy(event.entity) },
        url: event.source_url,
    };
}

export function monthJsonLd(view: MonthView, theme: MonthTheme, year: number, dataAsOf: string): string {
    const seo = monthSeo(view, theme, year);
    const faq = monthFaq(view, theme, year);
    const items = view.entries.flatMap(({ event }) => {
        const item = schemaItem(event);
        return item ? [item] : [];
    });
    const entries = items.map((item, index) => ({ '@type': 'ListItem', position: index + 1, item }));
    const breadcrumbs = buildBreadcrumbList([
        { name: 'Home', item: SITE },
        { name: `Agentic Calendar ${year}`, item: `${SITE}/calendar/${year}` },
        { name: theme.name, item: seo.canonical },
    ]);

    return JSON.stringify({
        '@context': 'https://schema.org',
        '@graph': [
            {
                '@type': 'CollectionPage',
                '@id': `${seo.canonical}#page`,
                url: seo.canonical,
                name: `${theme.name} ${year} AI Calendar`,
                description: seo.description,
                inLanguage: 'en',
                dateModified: dataAsOf,
                isPartOf: {
                    '@type': 'WebSite',
                    '@id': `${SITE}/#website`,
                    url: SITE,
                    name: 'ai.dosa.dev - Awesome AI Tools',
                },
                mainEntity: { '@id': `${seo.canonical}#entries` },
            },
            { ...breadcrumbs, '@id': `${seo.canonical}#breadcrumb` },
            {
                '@type': 'ItemList',
                '@id': `${seo.canonical}#entries`,
                numberOfItems: entries.length,
                itemListElement: entries,
            },
            {
                '@type': 'FAQPage',
                mainEntity: faq.map(({ question, answer }) => ({
                    '@type': 'Question',
                    name: question,
                    acceptedAnswer: { '@type': 'Answer', text: answer },
                })),
            },
        ],
    }).replace(/</g, '\\u003c');
}

function markdownCell(value: string): string {
    return calendarCopy(value).replace(/\|/g, '\\|');
}

export function monthMarkdown(view: MonthView, theme: MonthTheme, year: number): string {
    const summary = monthSummaryText(view, theme, year);
    const rows = view.entries.map(({ day, event }) => {
        const historical = event.confidence === 'historical';
        const date = historical
            ? `${theme.name} ${day} (originally ${event.date})`
            : rangeLabel(event);
        const openWeights = event.open_weights === true
            ? `Yes${event.license ? ` (${calendarCopy(event.license)})` : ''}`
            : 'No';
        return `| ${markdownCell(date)} | ${markdownCell(event.title)} | ${historical ? 'anniversary' : `${year} event`} | ${markdownCell(CONFIDENCE_LABEL[event.confidence])} | ${markdownCell(event.region)} | ${markdownCell(openWeights)} | ${event.source_url} |`;
    });
    const faq = monthFaq(view, theme, year).flatMap(({ question, answer }) => [`### ${question}`, '', answer, '']);

    return [
        `# ${theme.name} ${year} AI Calendar`,
        '',
        summary,
        '',
        `Data as of ${DATA_AS_OF}.`,
        '',
        `| Date | Entry | Kind (${year} event / anniversary) | Label | Region | Open weights | Source URL |`,
        '| --- | --- | --- | --- | --- | --- | --- |',
        ...rows,
        '',
        ...faq,
        `Methodology: Historical anniversaries use their original month and day. Dated events use published dates and linked sources. Confidence labels identify historical, confirmed, announced, expected and prediction records. Data as of ${DATA_AS_OF}.`,
    ].join('\n');
}

export function calendarLlmsSection(preview: boolean, year: number, publishedMonths: string[]): string[] {
    if (preview) return [];
    const months = publishedMonths.flatMap((slug) => {
        const theme = MONTHS.find((month) => month.slug === slug);
        if (!theme) return [];
        const url = `${SITE}/calendar/${year}/${theme.slug}`;
        return [`- [${theme.name} ${year} AI Calendar](${url}) (Markdown: ${url}.md)`];
    });
    return months.length ? [`## Agentic Calendar ${year}`, '', ...months] : [];
}
