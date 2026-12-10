import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const { preview } = JSON.parse(readFileSync(resolve('calendar.config.json'), 'utf8'));

if (preview) {
    const headersPath = resolve('dist/client/_headers');
    const calendarRule = '/calendar/*/*.md\n  X-Robots-Tag: noindex';
    const existing = existsSync(headersPath) ? readFileSync(headersPath, 'utf8') : '';
    const lines = existing.split(/\r?\n/);
    const hasCalendarRule = lines.some((line, index) =>
        line.trim() === '/calendar/*/*.md' && lines[index + 1]?.trim().toLowerCase() === 'x-robots-tag: noindex',
    );

    if (!hasCalendarRule) {
        const separator = !existing ? '' : /\r?\n\r?\n$/.test(existing) ? '' : existing.endsWith('\n') ? '\n' : '\n\n';
        writeFileSync(headersPath, `${existing}${separator}${calendarRule}\n`);
    }
}
