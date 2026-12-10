import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { buildCsv, buildIcs, buildJson } from './exports.js';
import { DATA_AS_OF, EVENTS, YEAR } from '../../src/lib/calendar/data.ts';

const root = fileURLToPath(new URL('../..', import.meta.url));
const output = resolve(root, 'public/calendar', String(YEAR), 'downloads');
const args = process.argv.slice(2);
const generatePdf = args.includes('--pdf');
const baseIndex = args.indexOf('--base');
const base = baseIndex >= 0 ? args[baseIndex + 1] : 'http://localhost:4401';
const dataPath = resolve(root, 'data/calendar/events.json');
const configPath = resolve(root, 'calendar.config.json');
const dataSource = readFileSync(dataPath);
const configSource = readFileSync(configPath);

function sha256(value) {
    return createHash('sha256').update(value).digest('hex');
}

async function generatePdfs() {
    const browser = await chromium.launch({
        headless: true,
        ...(process.env.CALENDAR_CHROME ? { executablePath: process.env.CALENDAR_CHROME } : {}),
    });
    try {
        const pages = [];
        for (const size of ['letter', 'a4']) {
            const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
            const url = new URL(`/calendar/${YEAR}/print-${size}/`, base).href;
            const response = await page.goto(url, { waitUntil: 'networkidle' });
            if (!response?.ok()) throw new Error(`Print route failed (${response?.status() ?? 'no response'}): ${url}`);
            const previewInputs = await page.locator('meta[name="calendar-inputs"]').getAttribute('content');
            const expectedInputs = `${inputHashes.events_sha256}:${inputHashes.config_sha256}`;
            if (previewInputs !== expectedInputs) {
                throw new Error(`Preview at ${base} was built from different calendar inputs; rebuild (bun run build) and restart the preview first.`);
            }
            await page.evaluate(() => document.fonts.ready);
            pages.push({ page, size });
        }
        mkdirSync(output, { recursive: true });
        for (const { page, size } of pages) {
            await page.pdf({
                path: resolve(output, `agentic-calendar-${YEAR}-${size}.pdf`),
                preferCSSPageSize: true,
                printBackground: true,
            });
        }
    } finally {
        await browser.close();
    }
}

const manifestPath = resolve(output, 'manifest.json');
const previousManifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : null;
const inputHashes = {
    events_sha256: sha256(dataSource),
    config_sha256: sha256(configSource),
};
const pdfSource = generatePdf ? inputHashes : previousManifest?.pdf_source ?? null;

const filenames = {
    events: `agentic-calendar-${YEAR}-events.ics`,
    history: `agentic-calendar-${YEAR}-on-this-day.ics`,
    csv: `agentic-calendar-${YEAR}.csv`,
    json: `agentic-calendar-${YEAR}.json`,
};

const exportContents = {
    [filenames.events]: buildIcs(EVENTS, 'events', { year: YEAR, dataAsOf: DATA_AS_OF }),
    [filenames.history]: buildIcs(EVENTS, 'on-this-day', { year: YEAR, dataAsOf: DATA_AS_OF }),
    [filenames.csv]: buildCsv(EVENTS, { year: YEAR }),
    [filenames.json]: buildJson(EVENTS, { year: YEAR, dataAsOf: DATA_AS_OF }),
};

if (generatePdf) await generatePdfs();

mkdirSync(output, { recursive: true });
for (const [name, contents] of Object.entries(exportContents)) {
    writeFileSync(resolve(output, name), contents);
}

const files = Object.fromEntries(
    [
        filenames.events,
        filenames.history,
        filenames.csv,
        filenames.json,
        `agentic-calendar-${YEAR}-letter.pdf`,
        `agentic-calendar-${YEAR}-a4.pdf`,
    ]
        .filter((name) => existsSync(resolve(output, name)))
        .map((name) => {
            const path = resolve(output, name);
            return [name, { bytes: statSync(path).size, sha256: sha256(readFileSync(path)) }];
        }),
);
const manifest = {
    year: YEAR,
    data_as_of: DATA_AS_OF,
    ...inputHashes,
    pdf_source: pdfSource,
    files,
};
writeFileSync(resolve(output, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
writeFileSync(resolve(root, 'src/lib/calendar/downloads-manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`Generated ${Object.keys(files).length} calendar downloads in ${output}`);
