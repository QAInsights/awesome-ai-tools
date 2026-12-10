/**
 * Validates data/calendar/events.json.
 *
 *   node scripts/calendar/validate.js               structure and rules (offline)
 *   node scripts/calendar/validate.js --check-urls  also requests every source URL
 *
 * Exit codes: 0 valid, 1 invalid.
 */

import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { checkUrl, coverage, eventSources, validateDataset } from './schema.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const config = JSON.parse(readFileSync(join(ROOT, 'calendar.config.json'), 'utf-8'));
const dataset = JSON.parse(readFileSync(join(ROOT, 'data', 'calendar', 'events.json'), 'utf-8'));

const errors = validateDataset(dataset, { year: config.year });
const events = Array.isArray(dataset.events) ? dataset.events : [];
const warnings = [];

if (process.argv.includes('--check-urls') && errors.length === 0) {
  const urls = [...new Set(events.flatMap((e) => eventSources(e).map((s) => s.url)))];
  const queue = [...urls];
  const results = [];
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      while (queue.length > 0) results.push(await checkUrl(queue.shift()));
    }),
  );
  for (const r of results) {
    if (r.status === 'unreachable') errors.push(`unreachable source URL (${r.detail}): ${r.url}`);
    if (r.status === 'blocked') warnings.push(`source refused an automated request (${r.detail}), check by hand: ${r.url}`);
  }
  console.log(`Checked ${urls.length} source URLs.`);
}

const { byRegion, byConfidence } = coverage(events);
console.log(`Calendar ${config.year}: ${events.length} events, data as of ${dataset.data_as_of}`);
console.log('By region:');
for (const [region, count] of Object.entries(byRegion)) {
  const thin = region !== 'Global' && count < config.min_events_per_region;
  console.log(`  ${region.padEnd(22)} ${String(count).padStart(3)}${thin ? `  (below target of ${config.min_events_per_region})` : ''}`);
}
console.log(`By confidence: ${Object.entries(byConfidence).map(([k, v]) => `${k} ${v}`).join(', ')}`);

for (const warning of warnings) console.warn(`warning: ${warning}`);
if (errors.length > 0) {
  console.error(`\n${errors.length} problem(s):`);
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}
console.log('Calendar data is valid.');
