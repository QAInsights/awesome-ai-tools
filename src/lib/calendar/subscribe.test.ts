import { describe, expect, test } from 'bun:test';
import { FEED_PATHS } from '../../../scripts/calendar/exports.js';
import { YEAR } from './data';
import { SUBSCRIBE_FEEDS, subscribeLinks } from './subscribe';

describe('calendar subscribe links', () => {
    test('uses the shared feed paths and year-specific names', () => {
        expect(SUBSCRIBE_FEEDS).toEqual([
            { kind: 'events', path: FEED_PATHS.events, name: `Agentic Calendar ${YEAR} Events` },
            { kind: 'history', path: FEED_PATHS['on-this-day'], name: `Agentic Calendar ${YEAR} On This Day` },
        ]);
    });

    test('builds Apple, Google, and Outlook subscriptions from a feed path', () => {
        const name = 'Agentic Calendar 2027 Events & History';
        const links = subscribeLinks(FEED_PATHS.events, name);
        const url = `https://ai.dosa.dev${FEED_PATHS.events}`;
        const apple = `webcal://ai.dosa.dev${FEED_PATHS.events}`;
        expect(links).toEqual({
            url,
            apple,
            google: `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(apple)}`,
            outlook: `https://outlook.live.com/calendar/0/addfromweb?url=${encodeURIComponent(url)}&name=${encodeURIComponent(name)}`,
        });
    });
});
