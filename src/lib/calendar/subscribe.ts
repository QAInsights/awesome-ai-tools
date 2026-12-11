import { FEED_PATHS } from '../../../scripts/calendar/exports.js';
import { YEAR } from './data';

export const SUBSCRIBE_FEEDS: { kind: 'events' | 'history'; path: string; name: string }[] = [
    { kind: 'events', path: FEED_PATHS.events, name: `Agentic Calendar ${YEAR} Events` },
    { kind: 'history', path: FEED_PATHS['on-this-day'], name: `Agentic Calendar ${YEAR} On This Day` },
];

export function subscribeLinks(path: string, name: string): { url: string; apple: string; google: string; outlook: string } {
    const url = `https://ai.dosa.dev${path}`;
    const apple = `webcal://ai.dosa.dev${path}`;
    const google = `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(apple)}`;
    const outlook = `https://outlook.live.com/calendar/0/addfromweb?url=${encodeURIComponent(url)}&name=${encodeURIComponent(name)}`;
    return { url, apple, google, outlook };
}
