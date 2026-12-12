import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { describe, expect, test } from 'bun:test';
import { DATA_AS_OF, EVENTS, YEAR } from '../../src/lib/calendar/data.ts';
import { eventPageEvents, eventPagePath } from '../../src/lib/calendar/event-pages.ts';
import { buildCsv, buildIcs, buildJson, FEED_PATHS } from './exports.js';

const output = new URL(`../../public/calendar/${YEAR}/downloads/`, import.meta.url);
const readDownload = (name) => readFileSync(new URL(name, output));
const sha256 = (value) => createHash('sha256').update(value).digest('hex');

describe('calendar downloads', () => {
    test('ICS, CSV, and JSON match the committed exports', () => {
        expect(readDownload(`agentic-calendar-${YEAR}-events.ics`).toString()).toBe(
            buildIcs(EVENTS, 'events', { year: YEAR, dataAsOf: DATA_AS_OF }),
        );
        expect(readDownload(`agentic-calendar-${YEAR}-on-this-day.ics`).toString()).toBe(
            buildIcs(EVENTS, 'on-this-day', { year: YEAR, dataAsOf: DATA_AS_OF }),
        );
        expect(readDownload(`agentic-calendar-${YEAR}.csv`).toString('utf8')).toBe(buildCsv(EVENTS, { year: YEAR }));
        expect(readDownload(`agentic-calendar-${YEAR}.json`).toString()).toBe(
            buildJson(EVENTS, { year: YEAR, dataAsOf: DATA_AS_OF }),
        );
    });

    test('manifest covers current data, configuration, and every generated download', () => {
        const manifest = JSON.parse(readDownload('manifest.json').toString());
        const buildManifest = JSON.parse(readFileSync(new URL('../../src/lib/calendar/downloads-manifest.json', import.meta.url), 'utf8'));
        const eventsHash = sha256(readFileSync(new URL('../../data/calendar/events.json', import.meta.url)));
        const configHash = sha256(readFileSync(new URL('../../calendar.config.json', import.meta.url)));
        expect(manifest.events_sha256).toBe(eventsHash);
        expect(manifest.config_sha256).toBe(configHash);
        if (manifest.pdf_source?.events_sha256 !== eventsHash || manifest.pdf_source?.config_sha256 !== configHash) {
            throw new Error('PDFs are stale for the current calendar inputs. Run `bun run calendar:downloads -- --pdf --base <preview>` to refresh them.');
        }
        expect(manifest.pdf_source).toEqual({ events_sha256: eventsHash, config_sha256: configHash });
        expect(buildManifest).toEqual(manifest);
        expect(manifest.year).toBe(YEAR);
        expect(manifest.data_as_of).toBe(DATA_AS_OF);

        const expected = [
            `agentic-calendar-${YEAR}-events.ics`,
            `agentic-calendar-${YEAR}-on-this-day.ics`,
            `agentic-calendar-${YEAR}.csv`,
            `agentic-calendar-${YEAR}.json`,
            `agentic-calendar-${YEAR}-letter.pdf`,
            `agentic-calendar-${YEAR}-a4.pdf`,
        ].sort();
        expect(Object.keys(manifest.files).sort()).toEqual(expected);
        for (const [name, details] of Object.entries(manifest.files)) {
            const bytes = readDownload(name);
            expect(details.bytes).toBe(statSync(new URL(name, output)).size);
            expect(details.sha256).toBe(sha256(bytes));
        }
    });
});

describe('ICS formatting', () => {
    test('uses exclusive end dates, escapes text, and folds at UTF-8 octet boundaries', () => {
        const event = {
            id: 'long-event',
            date: `${YEAR}-01-03`,
            end_date: `${YEAR}-01-04`,
            title: `AI, Lab; ${'é'.repeat(55)}`,
            summary: 'A comma, a semicolon; and a backslash \\.',
            entity: 'Example Lab',
            source_url: 'https://example.com/events',
            confidence: 'confirmed',
            location: 'City, Country; Hall',
        };
        const ics = buildIcs([event], 'events', { year: YEAR, dataAsOf: DATA_AS_OF });
        const lines = ics.split('\r\n').filter(Boolean);
        const unfolded = ics.replace(/\r\n /g, '');
        expect(ics).toContain('DTEND;VALUE=DATE:20270105');
        expect(ics).toContain('SUMMARY:AI\\, Lab\\;');
        expect(unfolded).toContain('DESCRIPTION:A comma\\, a semicolon\\; and a backslash \\\\.\\nSource: https://example.com/events');
        expect(ics).toContain('LOCATION:City\\, Country\\; Hall');
        expect(lines.every((line) => Buffer.byteLength(line, 'utf8') <= 75)).toBe(true);
        expect(lines.some((line) => line.startsWith(' '))).toBe(true);
        expect(ics).not.toMatch(/(?<!\r)\n|\r(?!\n)/);
        expect(ics).toContain(`DTSTAMP:${DATA_AS_OF.replaceAll('-', '')}T000000Z`);
        expect(ics).toContain('STATUS:CONFIRMED');
        expect(ics).toContain('TRANSP:TRANSPARENT');
    });

    test('maps Feb 29 anniversaries to Feb 28 and excludes predictions and undated entries', () => {
        const history = {
            id: 'leap-day',
            date: '2020-02-29',
            title: 'Leap Day',
            summary: 'A historical event.',
            source_url: 'https://example.com/leap',
            confidence: 'historical',
        };
        const prediction = { ...history, id: 'prediction', date: `${YEAR}-02-01`, confidence: 'prediction' };
        const undated = { ...history, id: 'undated', date: null, confidence: 'expected' };
        const historyIcs = buildIcs([history, prediction, undated], 'on-this-day', { year: YEAR, dataAsOf: DATA_AS_OF });
        const eventsIcs = buildIcs([history, prediction, undated], 'events', { year: YEAR, dataAsOf: DATA_AS_OF });
        expect(historyIcs).toContain('DTSTART;VALUE=DATE:20270228');
        expect(historyIcs).toContain('DTEND;VALUE=DATE:20270301');
        expect(historyIcs).toContain('SUMMARY:On this day in 2020: Leap Day');
        expect(historyIcs).toContain('TRANSP:TRANSPARENT');
        expect(historyIcs).not.toContain('prediction@ai.dosa.dev');
        expect(historyIcs).not.toContain('undated@ai.dosa.dev');
        expect(eventsIcs).not.toContain('leap-day@ai.dosa.dev');
        expect(eventsIcs).not.toContain('prediction@ai.dosa.dev');
        expect(eventsIcs).not.toContain('undated@ai.dosa.dev');
    });

    test('adds daily refresh metadata and per-event modification stamps to live feeds', () => {
        const eventFeed = buildIcs(EVENTS, 'events', { year: YEAR, dataAsOf: DATA_AS_OF, feed: true });
        const historyFeed = buildIcs(EVENTS, 'on-this-day', { year: YEAR, dataAsOf: DATA_AS_OF, feed: true });
        expect(eventFeed).toContain('NAME:Agentic Calendar 2027 Events');
        expect(eventFeed).toContain('X-WR-CALDESC:Dated AI events for 2027 from ai.dosa.dev');
        expect(eventFeed).toContain('REFRESH-INTERVAL;VALUE=DURATION:P1D');
        expect(eventFeed).toContain('X-PUBLISHED-TTL:P1D');
        expect(eventFeed).toContain('URL:https://ai.dosa.dev/calendar/2027');
        expect(eventFeed).toContain(`SOURCE;VALUE=URI:https://ai.dosa.dev${FEED_PATHS.events}`);
        expect(historyFeed).toContain('NAME:Agentic Calendar 2027 On This Day');
        expect(historyFeed).toContain('X-WR-CALDESC:This day in AI history\\, from ai.dosa.dev');
        expect(historyFeed).toContain(`SOURCE;VALUE=URI:https://ai.dosa.dev${FEED_PATHS['on-this-day']}`);

        const eventBlocks = eventFeed.split('BEGIN:VEVENT').slice(1);
        expect(eventBlocks).toHaveLength(45);
        for (const block of [...eventBlocks, ...historyFeed.split('BEGIN:VEVENT').slice(1)]) {
            const stamp = block.match(/DTSTAMP:(.+)/)?.[1];
            expect(stamp).toBeDefined();
            expect(block).toContain(`LAST-MODIFIED:${stamp}`);
        }
    });
});

test('CSV quotes commas and quotes, includes a BOM, and uses CRLF', () => {
    const event = {
        id: 'quoted',
        date: `${YEAR}-06-10`,
        title: 'AI, "next"',
        summary: 'Quote, comma, and "quote"',
        confidence: 'confirmed',
    };
    const csv = buildCsv([event], { year: YEAR });
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain('"Quote, comma, and ""quote"""');
    expect(csv).toContain('ai.dosa.dev/calendar/2027/events/quoted');
    expect(csv).not.toMatch(/(?<!\r)\n/);
});

test('uses event-page URLs in event exports and month anchors for ineligible events', () => {
    const eligible = eventPageEvents(EVENTS, YEAR)[0];
    const ineligible = { ...eligible, id: 'expected-event', confidence: 'expected' };
    const events = [eligible, ineligible];
    const eventPath = `${'https://ai.dosa.dev'}${eventPagePath(eligible, YEAR)}`;
    const monthPath = `https://ai.dosa.dev/calendar/${YEAR}/january#day-4`;
    const ics = buildIcs(events, 'events', { year: YEAR, dataAsOf: DATA_AS_OF });
    const csv = buildCsv(events, { year: YEAR });
    const json = JSON.parse(buildJson(events, { year: YEAR, dataAsOf: DATA_AS_OF }));

    expect(ics).toContain(`URL:${eventPath}`);
    expect(ics).toContain(`URL:${monthPath}`);
    expect(csv).toContain(eventPath);
    expect(csv).toContain(monthPath);
    expect(json.events[0].page_url).toBe(eventPath);
    expect(json.events[1].page_url).toBe(monthPath);
});
