import { describe, expect, test } from 'bun:test';
import { countdownTickerText, embedIframeSnippet, embedMarkdownSnippet, pickNextIndex } from './embed';

describe('calendar countdown embed helpers', () => {
    test('picks the first upcoming or live event before, between, during, and after events', () => {
        const items = [
            { start: '2027-01-10', end: '2027-01-12' },
            { start: '2027-01-14', end: '2027-01-14' },
        ];
        expect(pickNextIndex(items, new Date(2027, 0, 1, 12))).toBe(0);
        expect(pickNextIndex(items, new Date(2027, 0, 13, 12))).toBe(1);
        expect(pickNextIndex(items, new Date(2027, 0, 11, 12))).toBe(0);
        expect(pickNextIndex(items, new Date(2027, 0, 15, 12))).toBe(-1);
    });

    test('formats upcoming tickers and live/past labels', () => {
        expect(countdownTickerText('2027-03-04', '2027-03-05', new Date(2027, 2, 2, 12)))
            .toMatch(/^\d+d \d{2}h \d{2}m \d{2}s$/);
        expect(countdownTickerText('2027-03-04', '2027-03-05', new Date(2027, 2, 4, 12))).toBe('Happening now');
        expect(countdownTickerText('2027-03-04', '2027-03-05', new Date(2027, 2, 6, 12))).toBe('Ended');
    });

    test('builds iframe snippets for event and next-event embeds with escaped titles', () => {
        const event = { id: 'research-brief', title: 'AI "research" <brief> & more' };
        expect(embedIframeSnippet({ event, theme: 'dark', next: false })).toBe(
            '<iframe src="https://ai.dosa.dev/calendar/embed/research-brief?theme=dark" width="360" height="150" style="border:0;border-radius:16px" title="Countdown to AI &quot;research&quot; &lt;brief&gt; &amp; more" loading="lazy"></iframe>',
        );
        expect(embedIframeSnippet({ event, theme: 'auto', next: true })).toContain(
            'src="https://ai.dosa.dev/calendar/embed/next" width="360" height="150"',
        );
        expect(embedIframeSnippet({ event, theme: 'auto', next: true })).toContain('title="Countdown to the next 2027 event"');
    });

    test('builds a linked Markdown countdown badge', () => {
        expect(embedMarkdownSnippet({ id: 'research-brief', title: 'AI [research] brief' })).toBe(
            '[![AI \\[research\\] brief countdown](https://ai.dosa.dev/calendar/2027/events/research-brief/countdown.svg)](https://ai.dosa.dev/calendar/2027/events/research-brief)',
        );
    });

    test('builds a linked Markdown badge for the next 2027 event', () => {
        expect(embedMarkdownSnippet({ id: 'research-brief', title: 'AI research brief' }, { next: true })).toBe(
            '[![Next 2027 AI event countdown](https://ai.dosa.dev/calendar/2027/countdown.svg)](https://ai.dosa.dev/calendar/2027)',
        );
    });
});
