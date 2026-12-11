import { describe, expect, test } from 'bun:test';
import type { CalendarEvent } from './data';
import { countdownBadgeSvg } from './countdown-badge';

function event(overrides: Partial<CalendarEvent> = {}): CalendarEvent {
    return {
        id: 'badge-event',
        date: '2027-03-04',
        end_date: '2027-03-04',
        title: 'A <long> AI & research "event" that needs a clearly truncated label',
        summary: 'A forecast event.',
        entity: 'OpenAI',
        model: null,
        region: 'Global',
        category: 'research',
        tier: 'standard',
        source_url: 'https://example.com',
        source_type: 'news',
        confidence: 'confirmed',
        last_verified: '2026-12-09',
        ...overrides,
    };
}

describe('countdown badge SVG', () => {
    test('renders a 480 by 96 month-colored badge with escaped, truncated text and a static mascot', () => {
        const svg = countdownBadgeSvg(event(), new Date(2027, 0, 11, 12));
        expect(svg).toContain('width="480" height="96" viewBox="0 0 480 96"');
        expect(svg).toContain('fill="#93CC6E"');
        expect(svg).toContain('&lt;long&gt; AI &amp; research &quot;event&quot;');
        expect(svg).toContain('…');
        expect(svg).toContain('id="');
        expect(svg).not.toContain('data-wf-motion="idle"');
        expect(svg).toContain('ai.dosa.dev/calendar');
    });

    test('covers the upcoming, tomorrow, live, and ended labels', () => {
        expect(countdownBadgeSvg(event(), new Date(2027, 0, 11, 12))).toContain('in 52 days · Mar 4');
        expect(countdownBadgeSvg(event(), new Date(2027, 2, 3, 12))).toContain('Tomorrow · Mar 4');
        expect(countdownBadgeSvg(event(), new Date(2027, 2, 4, 12))).toContain('Happening now');
        expect(countdownBadgeSvg(event(), new Date(2027, 2, 5, 12))).toContain('Ended');
    });

    test('XML-escapes the accessible label too', () => {
        const svg = countdownBadgeSvg(event({ title: 'A & B <C>' }), new Date(2027, 2, 4, 12));
        expect(svg).toContain('aria-label="A &amp; B &lt;C&gt;: Happening now"');
    });
});
