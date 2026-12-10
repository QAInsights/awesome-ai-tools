import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const { preview } = JSON.parse(readFileSync(resolve('calendar.config.json'), 'utf8'));

if (preview) {
    writeFileSync(resolve('dist/client/_headers'), '/calendar/*/*.md\n  X-Robots-Tag: noindex\n');
}
