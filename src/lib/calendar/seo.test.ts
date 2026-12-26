import { describe, expect, test } from 'bun:test';
import { DATA_AS_OF, EVENTS, YEAR, buildMonth, type CalendarEvent } from './data';
import { MONTHS } from './tokens';
import { eventPageEvents, eventPagePath, eventPageSchemaItem, hasEventPage } from './event-pages';
import {
    attachPredictions,
    calendarLlmsSection,
    calendarYearFaq,
    calendarYearEntriesAnswer,
    calendarYearJsonLd,
    calendarYearMarkdown,
    calendarYearMonths,
    calendarYearSeo,
    calendarYearSummary,
    historyDayCount,
    monthFaq,
    monthJsonLd,
    monthMarkdown,
    monthSeo,
    monthSummaryText,
} from './seo';

function event(id: string, overrides: Partial<CalendarEvent> = {}): CalendarEvent {
    return {
        id,
        date: '2024-02-12',
        title: id,
        summary: `Summary for ${id}`,
        entity: 'Sample Lab',
        model: null,
        region: 'North America',
        category: 'model-release',
        tier: 'hero',
        source_url: `https://example.com/${id}`,
        source_type: 'official-blog',
        confidence: 'historical',
        last_verified: '2026-12-09',
        ...overrides,
    };
}

describe('monthSeo', () => {
    test('keeps the title within 65 characters for every month', () => {
        for (const theme of MONTHS) {
            const seo = monthSeo(buildMonth([], YEAR, theme.index + 1), theme, YEAR);
            expect(seo.title.length).toBeLessThanOrEqual(65);
        }
    });

    test('builds unique descriptions of at most 155 characters for every month', () => {
        const descriptions = MONTHS.map((theme) =>
            monthSeo(buildMonth(EVENTS, YEAR, theme.index + 1), theme, YEAR).description,
        );

        expect(new Set(descriptions).size).toBe(12);
        for (const description of descriptions) {
            expect(description.length).toBeLessThanOrEqual(155);
            expect(description).not.toContain('…');
        }
    });

    test('uses a no-trailing-slash canonical and an adjacent Markdown mirror', () => {
        const theme = MONTHS[1]!;
        const seo = monthSeo(buildMonth([], YEAR, theme.index + 1), theme, YEAR);

        expect(seo.title).toBe('February 2027 AI Calendar: Events and AI History | ai.dosa.dev');
        expect(seo.canonical).toBe('https://ai.dosa.dev/calendar/2027/february');
        expect(seo.markdownUrl).toBe('https://ai.dosa.dev/calendar/2027/february.md');
    });

    test('builds a data-driven description from real February entries without truncating names', () => {
        const theme = MONTHS[1]!;
        const realMonth = buildMonth(EVENTS, YEAR, theme.index + 1);
        const description = monthSeo(realMonth, theme, YEAR).description;

        expect(description.length).toBeLessThanOrEqual(155);
        expect(description).toContain('AAAI-27, AI Engineer Europe and India AI Fest');
        expect(description).toContain('anniversaries of GLM-5.');
        expect(description).not.toContain('…');
        expect(description.endsWith('Every entry links its source.')).toBe(true);
    });

    test('drops whole names from long descriptions, keeping a complete event and anniversary', () => {
        const theme = MONTHS[1]!;
        const longMonth = buildMonth([
            event('event-short', {
                date: '2027-02-12',
                title: 'AAAI-27',
                confidence: 'confirmed',
                tier: 'standard',
            }),
            event('event-two', {
                date: '2027-02-14',
                title: 'Large Symposium on Artificial Intelligence',
                confidence: 'confirmed',
                tier: 'standard',
            }),
            event('event-three', {
                date: '2027-02-18',
                title: 'Robotics and Machine Learning Conference',
                confidence: 'confirmed',
                tier: 'standard',
            }),
            event('history-alpha', { date: '2024-02-01', model: 'Historic Model Alpha' }),
            event('history-beta', { date: '2024-02-02', model: 'Historic Model Beta' }),
            event('history-gamma', { date: '2024-02-03', model: 'Historic Model Gamma' }),
        ], YEAR, 2);
        const longDescription = monthSeo(longMonth, theme, YEAR).description;

        expect(longDescription.length).toBeLessThanOrEqual(155);
        expect(longDescription).not.toContain('…');
        expect(longDescription.endsWith('Every entry links its source.')).toBe(true);
        expect(longDescription).toContain('AAAI-27');
        expect(longDescription).toContain('Historic Model Alpha');
        expect(longDescription).not.toContain('Large Symposium on Artificial Intelligence');
        expect(longDescription).not.toContain('Historic Model Beta');
    });

    test('uses the fallback when a month has no events or anniversaries', () => {
        const theme = MONTHS[1]!;
        const description = monthSeo(buildMonth([], YEAR, 2), theme, YEAR).description;

        expect(description).toBe(
            'February 2027 AI calendar: sourced AI events and anniversaries. Every entry links its source.',
        );
    });
});

describe('calendar year helpers', () => {
    test('uses event-page URLs in event schema while preserving the primary source', () => {
        const item = eventPageEvents(EVENTS, YEAR).find((event) => hasEventPage(event, YEAR))!;

        expect(eventPageSchemaItem(item, YEAR)).toMatchObject({
            '@type': 'Event',
            url: `https://ai.dosa.dev${eventPagePath(item, YEAR)}`,
            sameAs: item.source_url,
        });
    });

    test('builds concise title, description, canonical, and data-generated answer', () => {
        const seo = calendarYearSeo(YEAR, EVENTS, DATA_AS_OF);
        const summary = calendarYearSummary(YEAR, EVENTS, DATA_AS_OF);

        expect(seo.title.length).toBeLessThanOrEqual(60);
        expect(seo.description.length).toBeLessThanOrEqual(155);
        expect(seo.title).toBe('Agentic Calendar 2027 | AI Events and History');
        expect(seo.canonical).toBe('https://ai.dosa.dev/calendar/2027');
        expect(seo.markdownUrl).toBe('https://ai.dosa.dev/calendar/2027.md');
        expect(seo.description).not.toContain('…');
        const dated = EVENTS.filter((item) =>
            (item.confidence === 'confirmed' || item.confidence === 'announced')
            && item.date?.startsWith(`${YEAR}-`),
        ).length;
        const history = new Set(EVENTS.filter((item) => item.confidence === 'historical' && item.date).map((item) => item.date!.slice(5))).size;
        const predictions = EVENTS.filter((item) => item.confidence === 'prediction').length;
        const updated = new Date(`${DATA_AS_OF}T00:00:00Z`).toLocaleDateString('en-US', {
            month: 'long',
            day: 'numeric',
            year: 'numeric',
            timeZone: 'UTC',
        });
        expect(history).toBe(147);
        expect(historyDayCount(EVENTS)).toBe(history);
        expect(summary).toBe(`${dated} dated events in ${YEAR}, ${history} days of AI history and ${predictions} predictions. Updated ${updated}.`);
        expect(summary).not.toContain('expected');
        expect(`${seo.title}${seo.description}${summary}`).not.toContain('\u2014');
    });

    test('keeps the year FAQ total and confidence counts', () => {
        const dated = EVENTS.filter((item) =>
            (item.confidence === 'confirmed' || item.confidence === 'announced')
            && item.date?.startsWith(`${YEAR}-`),
        ).length;
        const historical = EVENTS.filter((item) => item.confidence === 'historical').length;
        const undated = EVENTS.filter((item) => item.confidence === 'expected').length;
        const predictions = EVENTS.filter((item) => item.confidence === 'prediction').length;
        const answer = calendarYearEntriesAnswer(YEAR, EVENTS, DATA_AS_OF);

        expect(dated + historical + undated + predictions).toBe(EVENTS.length);
        expect(answer).toBe('The calendar has 258 entries: 57 dated events in 2027, 190 anniversaries from AI history, 2 events with no date yet and 9 predictions. Updated December 25, 2026.');
        expect(calendarYearFaq(YEAR, EVENTS, DATA_AS_OF).find(({ question }) => question === 'How many entries are in the calendar?')?.answer).toBe(answer);
    });

    test('builds a four-node year graph with twelve web pages and shared FAQ strings', () => {
        const graph = JSON.parse(calendarYearJsonLd(YEAR, EVENTS, DATA_AS_OF))['@graph'] as Record<string, unknown>[];
        const faq = calendarYearFaq(YEAR, EVENTS, DATA_AS_OF);
        const structuredFaq = (graph.find((item) => item['@type'] === 'FAQPage')!.mainEntity as {
            name: string;
            acceptedAnswer: { text: string };
        }[]).map(({ name, acceptedAnswer }) => ({ question: name, answer: acceptedAnswer.text }));
        const itemList = graph.find((item) => item['@type'] === 'ItemList')!;
        const monthItems = itemList.itemListElement as { item: Record<string, unknown> }[];

        expect(graph.map((item) => item['@type'])).toEqual([
            'CollectionPage',
            'BreadcrumbList',
            'ItemList',
            'FAQPage',
        ]);
        expect(graph[0]).toMatchObject({
            '@id': 'https://ai.dosa.dev/calendar/2027#page',
            dateModified: DATA_AS_OF,
            mainEntity: { '@id': 'https://ai.dosa.dev/calendar/2027#months' },
        });
        expect(itemList.numberOfItems).toBe(12);
        expect(monthItems).toHaveLength(12);
        expect(monthItems.every(({ item }) => item['@type'] === 'WebPage' && typeof item.url === 'string')).toBe(true);
        expect((graph[1]?.itemListElement as { name: string }[]).map(({ name }) => name)).toEqual([
            'Home',
            'Agentic Calendar 2027',
        ]);
        expect(structuredFaq).toEqual(faq);
        expect(faq.map(({ question }) => question)).toEqual([
            'What is the Agentic Calendar 2027?',
            'How many entries are in the calendar?',
            'How are the dates checked?',
        ]);
        expect(faq[2]?.answer).toBe(monthFaq(buildMonth(EVENTS, YEAR, 2), MONTHS[1]!, YEAR)[3]?.answer);
    });

    test('renders all month tiles, undated expected events, and the December prediction link in Markdown', () => {
        const months = calendarYearMonths(YEAR, EVENTS);
        const markdown = calendarYearMarkdown(YEAR, EVENTS, DATA_AS_OF);

        expect(months).toHaveLength(12);
        expect(months.every(({ highlights }) => highlights.length <= 2)).toBe(true);
        expect(markdown).toContain('# Agentic Calendar 2027');
        expect(markdown).toContain('## Dates to be announced');
        expect(markdown).toContain('NeurIPS 2027 in Europe');
        expect(markdown).toContain('AJCAI 2027 in Sydney');
        expect(markdown).toContain('/calendar/2027/december#predictions');
        for (const link of ['/2027/tabletop', '/2027/bets', '/2027/events.json', '/2027/downloads/agentic-calendar-2027.csv', '/subscribe.ics', '/on-this-day.ics']) {
            expect(markdown).toContain(`(https://ai.dosa.dev/calendar${link})`);
        }
        expect(markdown).toContain('| January | Chips and Compute |');
        expect(markdown).toContain('| December | Year in Review and Predictions |');
    });
});

describe('answer-first summary', () => {
    test('uses sentence punctuation without whitespace before punctuation', () => {
        const theme = MONTHS[1]!;
        const summary = monthSummaryText(buildMonth(EVENTS, YEAR, 2), theme, YEAR);

        expect(summary).toContain('AI Engineer Europe in London (Feb 17 to 19); Whisper-1 leaves the OpenAI API (Feb 26).');
        expect(summary).toContain('. Anniversaries include ');
        expect(summary).not.toMatch(/\s[;,.]/);
    });
});

describe('month JSON-LD and FAQ', () => {
    const theme = MONTHS[1]!;
    const emptyFaq = monthFaq(buildMonth([], YEAR, 2), theme, YEAR);
    const view = buildMonth([
        event('history', { date: '2024-02-12', title: 'Historic Model' }),
        event('scheduled', {
            date: '2027-02-16',
            end_date: '2027-02-18',
            title: 'Sample Conference',
            summary: 'A future AI conference.',
            entity: 'Sample Organizer',
            confidence: 'confirmed',
            category: 'conference',
            location: 'Montreal',
        }),
        event('scheduled-location', {
            date: '2027-02-20',
            title: 'City Conference',
            confidence: 'announced',
            category: 'conference',
            location: 'Toronto, Canada',
        }),
        event('licensed-model', {
            date: '2024-02-24',
            title: 'Licensed Open Model',
            tier: 'minor',
            open_weights: true,
            license: 'Apache-2.0',
        }),
        event('prediction', {
            date: null,
            title: 'Unscheduled Forecast',
            confidence: 'prediction',
        }),
    ], YEAR, 2);

    test('returns one graph with collection, breadcrumbs, entries, and FAQ nodes', () => {
        const jsonLd = JSON.parse(monthJsonLd(view, theme, YEAR, '2026-12-09'));
        const graph = jsonLd['@graph'] as Record<string, unknown>[];

        expect(jsonLd['@context']).toBe('https://schema.org');
        expect(graph.map((item) => item['@type'])).toEqual([
            'CollectionPage',
            'BreadcrumbList',
            'ItemList',
            'FAQPage',
        ]);
        expect(graph[0]).toMatchObject({
            '@id': 'https://ai.dosa.dev/calendar/2027/february#page',
            dateModified: '2026-12-09',
            mainEntity: { '@id': 'https://ai.dosa.dev/calendar/2027/february#entries' },
        });
        expect((graph[1]?.itemListElement as { name: string }[]).map(({ name }) => name)).toEqual([
            'Home',
            'Agentic Calendar 2027',
            'February',
        ]);
    });

    test('serializes dated entries as Events and historical anniversaries as CreativeWork', () => {
        const graph = JSON.parse(monthJsonLd(view, theme, YEAR, '2026-12-09'))['@graph'] as Record<string, unknown>[];
        const itemList = graph.find((item) => item['@type'] === 'ItemList')!;
        const items = itemList.itemListElement as { item: Record<string, unknown> }[];
        const scheduled = items.map(({ item }) => item).find((item) => item['@type'] === 'Event')!;
        const locationEvent = items.map(({ item }) => item).find((item) => item.name === 'City Conference')!;
        const historical = items.map(({ item }) => item).find((item) => item['@type'] === 'CreativeWork')!;

        expect(scheduled).toMatchObject({
            startDate: '2027-02-16',
            endDate: '2027-02-18',
            eventStatus: 'https://schema.org/EventScheduled',
            eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
            image: {
                '@type': 'ImageObject',
                url: 'https://ai.dosa.dev/images/og/pages/calendar/2027/events/scheduled.png',
                width: 1200,
                height: 630,
            },
            location: {
                '@type': 'Place',
                name: 'Montreal',
                address: { '@type': 'PostalAddress', addressLocality: 'Montreal' },
            },
            organizer: { '@type': 'Organization', name: 'Sample Organizer', url: 'https://example.com' },
            performer: { '@type': 'Organization', name: 'Sample Organizer' },
            offers: { '@type': 'Offer', url: 'https://example.com/scheduled' },
            url: 'https://example.com/scheduled',
        });
        expect(scheduled.startDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(scheduled.url).toBeTruthy();
        expect(locationEvent).toMatchObject({
            eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
            location: {
                '@type': 'Place',
                name: 'Toronto, Canada',
                address: {
                    '@type': 'PostalAddress',
                    addressLocality: 'Toronto',
                    addressCountry: 'Canada',
                },
            },
        });
        expect(items.map(({ item }) => item.name)).not.toContain('Unscheduled Forecast');
        expect(historical).toMatchObject({
            datePublished: '2024-02-12',
            author: { '@type': 'Organization', name: 'Sample Lab' },
            publisher: { '@type': 'Organization', name: 'Sample Lab' },
            url: 'https://example.com/history',
        });
        expect(itemList.numberOfItems).toBe(view.entries.length);
    });

    test('keeps FAQ JSON-LD answers in sync with the visible FAQ data', () => {
        const graph = JSON.parse(monthJsonLd(view, theme, YEAR, '2026-12-09'))['@graph'] as Record<string, unknown>[];
        const faqNode = graph.find((item) => item['@type'] === 'FAQPage')!;
        const structuredFaq = (faqNode.mainEntity as {
            name: string;
            acceptedAnswer: { text: string };
        }[]).map(({ name, acceptedAnswer }) => ({ question: name, answer: acceptedAnswer.text }));

        expect(structuredFaq).toEqual(monthFaq(view, theme, YEAR));
    });

    test('generates the required four questions and confidence guidance from month data', () => {
        const faq = monthFaq(view, theme, YEAR);

        expect(faq.map(({ question }) => question)).toEqual([
            'What AI events happen in February 2027?',
            'Which AI anniversaries fall in February?',
            'Which open-weight AI models are on this page?',
            'How are these dates checked?',
        ]);
        expect(faq[0]?.answer).toContain('Sample Conference (Feb 16 to 18, Montreal)');
        expect(faq[1]?.answer).toContain('Historic Model (2024)');
        expect(faq[2]?.answer).toContain('Licensed Open Model (Apache-2.0)');
        for (const label of ['Historical:', 'Confirmed:', 'Announced:', 'Expected:', 'Prediction:']) {
            expect(faq[3]?.answer).toContain(label);
        }
        expect(faq[3]?.answer).toContain('primary sources and published news reports');
        expect(faq[3]?.answer).toContain('Data as of');
    });

    test('gives clear answers when a month has no dated events or anniversaries', () => {
        expect(emptyFaq[0]?.answer).toContain('No dated AI events');
        expect(emptyFaq[1]?.answer).toContain('No AI anniversaries');
        expect(emptyFaq[2]?.answer).toContain('No open-weight AI models');
    });

    test('keeps title, description, and FAQ copy free of em dashes', () => {
        const seo = monthSeo(view, theme, YEAR);
        const faq = monthFaq(view, theme, YEAR);

        expect(`${seo.title}${seo.description}${faq.map(({ question, answer }) => question + answer).join('')}`).not.toContain('\u2014');
    });
});

describe('month predictions', () => {
    test('attaches undated predictions to December only', () => {
        const predictions = [
            event('forecast', {
                date: null,
                confidence: 'prediction',
                attributed_to: 'Sample Report',
            }),
        ];
        const december = attachPredictions(buildMonth(predictions, YEAR, 12), predictions);
        const november = attachPredictions(buildMonth(predictions, YEAR, 11), predictions);

        expect(december.predictions.map(({ id }) => id)).toEqual(['forecast']);
        expect(november.predictions).toEqual([]);
        expect(december.entries).toEqual([]);
    });

    test('adds prediction FAQ content whenever a month view carries predictions', () => {
        const prediction = event('forecast', {
            date: null,
            confidence: 'prediction',
            attributed_to: 'Sample Report',
        });
        const view = { ...buildMonth([], YEAR, 11), predictions: [prediction] };
        const faq = monthFaq(view, MONTHS[10]!, YEAR);

        expect(faq.at(-1)).toEqual({
            question: 'What do forecasters predict for AI in 2027?',
            answer: 'Named sources forecast: forecast (forecast by Sample Report).',
        });
    });

    test('includes December forecasts in the FAQ and Markdown but not the JSON-LD ItemList', () => {
        const theme = MONTHS[11]!;
        const view = buildMonth(EVENTS, YEAR, 12);
        const predictionFaq = monthFaq(view, theme, YEAR).find(({ question }) =>
            question === 'What do forecasters predict for AI in 2027?',
        );
        const graph = JSON.parse(monthJsonLd(view, theme, YEAR, DATA_AS_OF))['@graph'] as Record<string, unknown>[];
        const itemList = graph.find((item) => item['@type'] === 'ItemList')!;
        const names = (itemList.itemListElement as { item: { name: string } }[]).map(({ item }) => item.name);
        const markdown = monthMarkdown(view, theme, YEAR);

        expect(predictionFaq?.answer).toContain('A US state law for consumer agents');
        expect(predictionFaq?.answer).toContain('forecast by State of AI Report 2026');
        expect(names).not.toContain('A US state law for consumer agents');
        expect(markdown).toContain('## 2027 predictions from named sources');
        expect(markdown).toContain('Forecast by State of AI Report 2026');
        expect(markdown).toContain('https://www.stateof.ai/2026-explore/predictions');
    });
});

describe('monthMarkdown and llms.txt', () => {
    test('renders the month summary, entry table, FAQ, and methodology', () => {
        const theme = MONTHS[1]!;
        const view = buildMonth(EVENTS, YEAR, theme.index + 1);
        const markdown = monthMarkdown(view, theme, YEAR);

        expect(markdown).toContain('# February 2027 AI Calendar');
        expect(markdown).toContain('Data as of ');
        expect(markdown).toContain(`| Date | Entry | Kind (${YEAR} event / anniversary) | Label | Region | Open weights | Source URL |`);
        expect(markdown).toContain('### What AI events happen in February 2027?');
        expect(markdown).toContain('Methodology:');
    });

    test('lists published month links only when preview is disabled', () => {
        expect(calendarLlmsSection(true, YEAR, ['february'])).toEqual([]);
        expect(calendarLlmsSection(false, YEAR, ['february'])).toEqual([
            '## Agentic Calendar 2027',
            '',
            '- [Agentic Calendar 2027](https://ai.dosa.dev/calendar/2027) (Markdown: https://ai.dosa.dev/calendar/2027.md)',
            '- [2027 interactive desk calendar](https://ai.dosa.dev/calendar/2027/tabletop)',
            '- [2027 AI bets](https://ai.dosa.dev/calendar/2027/bets)',
            '- [Calendar entries with dates, confidence labels and sources (JSON)](https://ai.dosa.dev/calendar/2027/events.json)',
            '- [Download calendar entries (CSV)](https://ai.dosa.dev/calendar/2027/downloads/agentic-calendar-2027.csv)',
            '- [Subscribe to Agentic Calendar 2027 Events](https://ai.dosa.dev/calendar/subscribe.ics)',
            '- [Subscribe to Agentic Calendar 2027 On This Day](https://ai.dosa.dev/calendar/on-this-day.ics)',
            '- [February 2027 AI Calendar](https://ai.dosa.dev/calendar/2027/february) (Markdown: https://ai.dosa.dev/calendar/2027/february.md)',
        ]);
    });
});
