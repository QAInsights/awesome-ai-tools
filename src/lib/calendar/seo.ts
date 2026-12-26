import { buildBreadcrumbList } from '../seo-jsonld';
import {
    buildMonth,
    CONFIDENCE_LABEL,
    DATA_AS_OF,
    EVENTS,
    formatDate,
    YEAR,
    type CalendarEvent,
    type MonthView,
} from './data';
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

export interface CalendarYearMonth {
    theme: MonthTheme;
    view: MonthView;
    highlights: CalendarEvent[];
}

export interface MonthWithPredictions extends MonthView {
    predictions: CalendarEvent[];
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

export function eventLocation(event: CalendarEvent): string | undefined {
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

export function attachPredictions(view: MonthView, events: CalendarEvent[] = EVENTS): MonthWithPredictions {
    return {
        ...view,
        predictions: view.month === 12
            ? events.filter((event) => event.confidence === 'prediction' && event.date === null)
            : [],
    };
}

function viewPredictions(view: MonthView | MonthWithPredictions): CalendarEvent[] {
    return 'predictions' in view ? view.predictions : attachPredictions(view).predictions;
}

export function calendarYearMonths(year: number, events: CalendarEvent[] = EVENTS): CalendarYearMonth[] {
    return MONTHS.map((theme) => {
        const view = buildMonth(events, year, theme.index + 1);
        const strips = view.strips.map(({ event }) => event);
        const heroAnniversaries = view.entries
            .filter(({ event }) => event.confidence === 'historical' && event.tier === 'hero')
            .map(({ event }) => event);
        return { theme, view, highlights: [...strips, ...heroAnniversaries].slice(0, 2) };
    });
}

export function undatedExpectedEvents(events: CalendarEvent[] = EVENTS): CalendarEvent[] {
    return events.filter((event) => event.confidence === 'expected' && event.date === null);
}

const CONFIDENCES = ['historical', 'confirmed', 'announced', 'expected', 'prediction'] as const;

export function historyDayCount(events: CalendarEvent[]): number {
    return new Set(events.filter((event) => event.confidence === 'historical' && event.date).map((event) => event.date!.slice(5))).size;
}

export function calendarYearSummary(
    year: number,
    events: CalendarEvent[] = EVENTS,
    dataAsOf: string = DATA_AS_OF,
): string {
    const dated = events.filter((event) =>
        (event.confidence === 'confirmed' || event.confidence === 'announced')
        && event.date?.startsWith(`${year}-`),
    ).length;
    const history = historyDayCount(events);
    const predictions = events.filter((event) => event.confidence === 'prediction').length;
    return `${dated} dated events in ${year}, ${history} days of AI history and ${predictions} predictions. Updated ${formatDate(dataAsOf)}.`;
}

export function calendarYearEntriesAnswer(
    year: number,
    events: CalendarEvent[] = EVENTS,
    dataAsOf: string = DATA_AS_OF,
): string {
    const dated = events.filter((event) =>
        (event.confidence === 'confirmed' || event.confidence === 'announced')
        && event.date?.startsWith(`${year}-`),
    ).length;
    const historical = events.filter((event) => event.confidence === 'historical').length;
    const undated = events.filter((event) => event.confidence === 'expected').length;
    const predictions = events.filter((event) => event.confidence === 'prediction').length;
    return `The calendar has ${events.length} entries: ${dated} dated events in ${year}, ${historical} anniversaries from AI history, ${undated} events with no date yet and ${predictions} predictions. Updated ${formatDate(dataAsOf)}.`;
}

export function calendarYearSeo(
    year: number,
    events: CalendarEvent[] = EVENTS,
    dataAsOf: string = DATA_AS_OF,
): MonthSeo {
    const canonical = `${SITE}/calendar/${year}`;
    const counts = CONFIDENCES.map((confidence) =>
        `${events.filter((event) => event.confidence === confidence).length} ${confidence}${confidence === 'prediction' ? 's' : ''}`,
    );
    return {
        title: `Agentic Calendar ${year} | AI Events and History`,
        description: `Agentic Calendar ${year}: ${events.length} entries (${counts.join(', ')}). Data as of ${dataAsOf}.`,
        canonical,
        markdownUrl: `${canonical}.md`,
    };
}

function datesCheckedAnswer(dataAsOf: string): string {
    return `We check dates against primary sources and published news reports. Each entry links to its source.\nHistorical: Events from earlier years.\nConfirmed: The organizer has confirmed the date.\nAnnounced: A published date that may move.\nExpected: A recurring event without a published date.\nPrediction: A forecast from a named source, not pinned to a date.\nData as of ${dataAsOf}.`;
}

export function calendarYearFaq(
    year: number,
    events: CalendarEvent[] = EVENTS,
    dataAsOf: string = DATA_AS_OF,
): MonthFaqItem[] {
    return [
        {
            question: `What is the Agentic Calendar ${year}?`,
            answer: `The Agentic Calendar ${year} brings together dated AI events and anniversaries, grouped by month with confidence labels and linked sources.`,
        },
        {
            question: 'How many entries are in the calendar?',
            answer: calendarYearEntriesAnswer(year, events, dataAsOf),
        },
        {
            question: 'How are the dates checked?',
            answer: datesCheckedAnswer(dataAsOf),
        },
    ].map(({ question, answer }) => ({
        question: calendarCopy(question),
        answer,
    }));
}

export function calendarYearJsonLd(
    year: number,
    events: CalendarEvent[] = EVENTS,
    dataAsOf: string = DATA_AS_OF,
): string {
    const seo = calendarYearSeo(year, events, dataAsOf);
    const faq = calendarYearFaq(year, events, dataAsOf);
    const items = MONTHS.map((theme, index) => {
        const url = `${SITE}/calendar/${year}/${theme.slug}`;
        return {
            '@type': 'ListItem',
            position: index + 1,
            item: {
                '@type': 'WebPage',
                '@id': url,
                url,
                name: `${theme.name} ${year} AI Calendar`,
            },
        };
    });
    const breadcrumbs = buildBreadcrumbList([
        { name: 'Home', item: SITE },
        { name: `Agentic Calendar ${year}`, item: seo.canonical },
    ]);

    return JSON.stringify({
        '@context': 'https://schema.org',
        '@graph': [
            {
                '@type': 'CollectionPage',
                '@id': `${seo.canonical}#page`,
                url: seo.canonical,
                name: `Agentic Calendar ${year}`,
                description: seo.description,
                inLanguage: 'en',
                dateModified: dataAsOf,
                isPartOf: {
                    '@type': 'WebSite',
                    '@id': `${SITE}/#website`,
                    url: SITE,
                    name: 'ai.dosa.dev - Awesome AI Tools',
                },
                mainEntity: { '@id': `${seo.canonical}#months` },
            },
            { ...breadcrumbs, '@id': `${seo.canonical}#breadcrumb` },
            {
                '@type': 'ItemList',
                '@id': `${seo.canonical}#months`,
                numberOfItems: items.length,
                itemListElement: items,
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

export function monthFaq(view: MonthView | MonthWithPredictions, theme: MonthTheme, year: number): MonthFaqItem[] {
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

    const predictions = viewPredictions(view);
    const faq = [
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
            answer: datesCheckedAnswer(DATA_AS_OF),
        },
    ];
    if (predictions.length) {
        faq.push({
            question: `What do forecasters predict for AI in ${year}?`,
            answer: `Named sources forecast: ${predictions.map((event) =>
                `${calendarCopy(event.title)} (forecast by ${calendarCopy(event.attributed_to ?? 'a named source')})`,
            ).join('; ')}.`,
        });
    }

    return faq.map(({ question, answer }) => ({
        question: calendarCopy(question),
        answer: answer.replace(/\u2014/g, ':').trim(),
    }));
}

function urlOrigin(url: string): string | undefined {
    try {
        return new URL(url).origin;
    } catch {
        return undefined;
    }
}

function organizerUrl(event: CalendarEvent): string | undefined {
    return urlOrigin(event.organizer_url?.trim() || event.source_url);
}

function eventOfferUrl(event: CalendarEvent): string | undefined {
    const url = event.source_type === 'news'
        ? event.organizer_url?.trim() ?? event.source_url
        : event.source_url;
    return /(?:^|[/.-])(?:cfp|call-for-papers)(?:[/.-]|$)/i.test(new URL(url).pathname) ? undefined : url;
}

function eventSchemaImage(event: CalendarEvent): Record<string, unknown> {
    const eventYear = event.date?.slice(0, 4);
    const url = eventYear === String(YEAR)
        ? `${SITE}/images/og/pages/calendar/${eventYear}/events/${event.id}.png`
        : `${SITE}/images/og-image.png`;
    return { '@type': 'ImageObject', url, width: 1200, height: 630 };
}

const US_REGION_NAMES = new Set([
    'Alabama', 'Alaska', 'Arizona', 'Arkansas', 'California', 'Colorado', 'Connecticut', 'Delaware', 'Florida',
    'Georgia', 'Hawaii', 'Idaho', 'Illinois', 'Indiana', 'Iowa', 'Kansas', 'Kentucky', 'Louisiana', 'Maine',
    'Maryland', 'Massachusetts', 'Michigan', 'Minnesota', 'Mississippi', 'Missouri', 'Montana', 'Nebraska',
    'Nevada', 'New Hampshire', 'New Jersey', 'New Mexico', 'New York', 'North Carolina', 'North Dakota', 'Ohio',
    'Oklahoma', 'Oregon', 'Pennsylvania', 'Rhode Island', 'South Carolina', 'South Dakota', 'Tennessee', 'Texas',
    'Utah', 'Vermont', 'Virginia', 'Washington', 'West Virginia', 'Wisconsin', 'Wyoming', 'District of Columbia',
]);

function placeSchema(location: string): Record<string, unknown> {
    const parts = location.split(',').map((part) => part.trim()).filter(Boolean);
    const address: Record<string, unknown> = { '@type': 'PostalAddress' };
    if (parts.length === 1) {
        if (parts[0] === 'Portugal') address.addressCountry = parts[0];
        else if (US_REGION_NAMES.has(parts[0]!)) address.addressRegion = parts[0];
        else address.addressLocality = parts[0];
    } else if (parts.length > 1) {
        const stateOnly = parts.length === 2 && parts[1] === 'United States' && US_REGION_NAMES.has(parts[0]!);
        if (stateOnly) address.addressRegion = parts[0];
        else address.addressLocality = parts[0];
        if (parts.length > 2) address.addressRegion = parts.slice(1, -1).join(', ');
        address.addressCountry = parts.at(-1);
    }
    return {
        '@type': 'Place',
        name: location,
        address,
    };
}

export function schemaItem(event: CalendarEvent): Record<string, unknown> | undefined {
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
    if (!event.date || event.confidence === 'prediction' || event.category !== 'conference') return undefined;

    const location = eventLocation(event);
    const offerUrl = eventOfferUrl(event);
    const hostUrl = organizerUrl(event);
    const host = {
        '@type': 'Organization',
        name: calendarCopy(event.entity),
        ...(hostUrl ? { url: hostUrl } : {}),
    };
    return {
        '@type': 'Event',
        name: calendarCopy(event.title),
        description: calendarCopy(event.summary),
        image: eventSchemaImage(event),
        startDate: event.date,
        ...(event.end_date ? { endDate: event.end_date } : {}),
        eventStatus: 'https://schema.org/EventScheduled',
        ...(location ? {
            eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
            location: placeSchema(location),
        } : {}),
        organizer: host,
        performer: { '@type': 'Organization', name: calendarCopy(event.entity) },
        ...(offerUrl ? { offers: { '@type': 'Offer', url: offerUrl } } : {}),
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

function calendarResourceLinks(year: number): string[] {
    const yearUrl = `${SITE}/calendar/${year}`;
    return [
        `- [${year} interactive desk calendar](${yearUrl}/tabletop)`,
        `- [${year} AI bets](${yearUrl}/bets)`,
        `- [Calendar entries with dates, confidence labels and sources (JSON)](${yearUrl}/events.json)`,
        `- [Download calendar entries (CSV)](${yearUrl}/downloads/agentic-calendar-${year}.csv)`,
        `- [Subscribe to Agentic Calendar ${year} Events](${SITE}/calendar/subscribe.ics)`,
        `- [Subscribe to Agentic Calendar ${year} On This Day](${SITE}/calendar/on-this-day.ics)`,
    ];
}

export function calendarYearMarkdown(
    year: number,
    events: CalendarEvent[] = EVENTS,
    dataAsOf: string = DATA_AS_OF,
): string {
    const months = calendarYearMonths(year, events);
    const monthRows = months.map(({ theme, view, highlights }) => {
        const url = `${SITE}/calendar/${year}/${theme.slug}`;
        const topEntries = highlights.length
            ? highlights.map((event) => markdownCell(event.title)).join('; ')
            : 'No featured entries';
        return `| ${theme.name} | ${markdownCell(theme.theme)} | ${view.entries.length} | ${topEntries} | ${url} | ${url}/print-letter | ${url}/print-a4 |`;
    });
    const expected = undatedExpectedEvents(events).map((event) =>
        `- **${markdownCell(event.title)}** (${CONFIDENCE_LABEL.expected}). [Source](${event.source_url})`,
    );
    const faq = calendarYearFaq(year, events, dataAsOf).flatMap(({ question, answer }) => [`### ${question}`, '', answer, '']);
    const decemberUrl = `${SITE}/calendar/${year}/december#predictions`;

    return [
        `# Agentic Calendar ${year}`,
        '',
        calendarYearSummary(year, events, dataAsOf),
        '',
        `Data as of ${dataAsOf}.`,
        '',
        ...calendarResourceLinks(year),
        '',
        '| Month | Theme | Entries | Top entries | Web | Letter | A4 |',
        '| --- | --- | ---: | --- | --- | --- | --- |',
        ...monthRows,
        '',
        '## Dates to be announced',
        '',
        ...(expected.length ? expected : ['No undated expected events are listed.']),
        '',
        `December predictions: [${year} predictions from named sources](${decemberUrl})`,
        '',
        ...faq,
        `Methodology: Dated records are grouped by calendar month. Historical anniversaries use their original month and day. Confidence labels follow the source evidence. Data as of ${dataAsOf}.`,
    ].join('\n');
}

export function monthMarkdown(view: MonthView | MonthWithPredictions, theme: MonthTheme, year: number): string {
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
    const predictions = viewPredictions(view);
    const faq = monthFaq(view, theme, year).flatMap(({ question, answer }) => [`### ${question}`, '', answer, '']);
    const predictionMarkdown = predictions.length
        ? [
            `## ${year} predictions from named sources`,
            '',
            ...predictions.flatMap((event) => [
                `### ${markdownCell(event.title)}`,
                '',
                markdownCell(event.summary),
                '',
                `Forecast by ${markdownCell(event.attributed_to ?? 'a named source')}. [Source](${event.source_url})`,
                '',
            ]),
        ]
        : [];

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
        ...predictionMarkdown,
        ...faq,
        `Methodology: Historical anniversaries use their original month and day. Dated events use published dates and linked sources. Confidence labels identify historical, confirmed, announced, expected and prediction records. Data as of ${DATA_AS_OF}.`,
    ].join('\n');
}

export function calendarLlmsSection(preview: boolean, year: number, publishedMonths: string[]): string[] {
    if (preview) return [];
    const yearUrl = `${SITE}/calendar/${year}`;
    const months = publishedMonths.flatMap((slug) => {
        const theme = MONTHS.find((month) => month.slug === slug);
        if (!theme) return [];
        const url = `${SITE}/calendar/${year}/${theme.slug}`;
        return [`- [${theme.name} ${year} AI Calendar](${url}) (Markdown: ${url}.md)`];
    });
    return [
        `## Agentic Calendar ${year}`,
        '',
        `- [Agentic Calendar ${year}](${yearUrl}) (Markdown: ${yearUrl}.md)`,
        ...calendarResourceLinks(year),
        ...months,
    ];
}
