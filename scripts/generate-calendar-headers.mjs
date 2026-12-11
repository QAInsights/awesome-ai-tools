import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const { preview } = JSON.parse(readFileSync(resolve('calendar.config.json'), 'utf8'));

if (preview) {
    const headersPath = resolve('dist/client/_headers');
    const calendarRules = [
        '/calendar/*/events.json\n  X-Robots-Tag: noindex',
        '/calendar/*/events/*.ics\n  X-Robots-Tag: noindex',
        '/calendar/:year/downloads/*\n  X-Robots-Tag: noindex',
        '/calendar/*.md\n  X-Robots-Tag: noindex',
        '/calendar/*/*.md\n  X-Robots-Tag: noindex',
    ];
    const existing = existsSync(headersPath) ? readFileSync(headersPath, 'utf8') : '';
    const lines = existing.split(/\r?\n/);
    const missingRules = calendarRules.filter((rule) => {
        const path = rule.split('\n')[0];
        return !lines.some((line, index) =>
            line.trim() === path && lines[index + 1]?.trim().toLowerCase() === 'x-robots-tag: noindex',
        );
    });

    if (missingRules.length) {
        const separator = !existing ? '' : /\r?\n\r?\n$/.test(existing) ? '' : existing.endsWith('\n') ? '\n' : '\n\n';
        writeFileSync(headersPath, `${existing}${separator}${missingRules.join('\n\n')}\n`);
    }
}
