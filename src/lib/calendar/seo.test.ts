import { describe, expect, test } from 'bun:test';
import { EVENTS, YEAR, buildMonth, type CalendarEvent } from './data';
import { MONTHS } from './tokens';
import { calendarLlmsSection, monthFaq, monthJsonLd, monthMarkdown, monthSeo, monthSummaryText } from './seo';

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
        expect(description).toContain('AAAI-27 and India AI Fest');
        expect(description).toContain('GLM-5, Qwen3.5-397B-A17B and Gemma');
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

describe('answer-first summary', () => {
    test('uses sentence punctuation without whitespace before punctuation', () => {
        const theme = MONTHS[1]!;
        const summary = monthSummaryText(buildMonth(EVENTS, YEAR, 2), theme, YEAR);

        expect(summary).toContain('India AI Fest in Bengaluru (Feb 15 to 18); AAAI-27 in Montreal (Feb 16 to 23).');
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
            location: 'Montreal',
        }),
        event('scheduled-location', {
            date: '2027-02-20',
            title: 'City Conference',
            confidence: 'announced',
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
            location: { '@type': 'Place', name: 'Montreal' },
            organizer: { '@type': 'Organization', name: 'Sample Organizer' },
            url: 'https://example.com/scheduled',
        });
        expect(scheduled.startDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(scheduled.url).toBeTruthy();
        expect(locationEvent).toMatchObject({
            eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
            location: { '@type': 'Place', name: 'Toronto, Canada' },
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
        expect(faq[3]?.answer).toContain('primary sources');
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
            '- [February 2027 AI Calendar](https://ai.dosa.dev/calendar/2027/february) (Markdown: https://ai.dosa.dev/calendar/2027/february.md)',
        ]);
    });
});
