import { BLOOM_AVATARS, BLOCKS_AVATARS, DOODLES_AVATARS, renderSvgFromPool } from '@winkfold/avatars/core';
import { EVENTS } from './data';

// Only smiling, winking or calm faces, so no company is drawn looking grumpy.
const FRIENDLY = new Set(['bright-eyed', 'side-eye-smirk', 'manic-glee', 'mischievous-plot', 'zen-bliss', 'shy-glance', 'wink-swagger', 'cheeky-bleb', 'ecstatic-pop', 'snooze-drift']);
const FRIENDLY_DOODLES = new Set(['winking', 'sparkling', 'starry-grin', 'smirking', 'blissful', 'beaming', 'laughing-tear', 'sunglasses', 'heart-eyes', 'shy', 'tongue-out']);
const FRIENDLY_BLOOM = new Set(['chuckle', 'peeking', 'wink', 'smirk', 'giddy', 'drowsy']);
const BLOCKS_POOL = BLOCKS_AVATARS.filter((a) => FRIENDLY.has(a.id.split('/')[1] ?? ''));
const DOODLES_POOL = DOODLES_AVATARS.filter((a) => FRIENDLY_DOODLES.has(a.id.split('/')[1] ?? ''));
const BLOOM_POOL = BLOOM_AVATARS.filter((a) => FRIENDLY_BLOOM.has(a.id.split('/')[1] ?? ''));
const ORGANIZATION_NAME = /\b(government|university|universit[eé]|union|nations|commission|parliament|senate|congress|council|ministry|municipality|white house|department|republic|foundation|agency|administration|unesco|itu|ieee|acm|summit|conference|report|forum|association|expo|fest|indaba|indabax)\b/i;
const ORGANIZATION_CATEGORIES = new Set(['conference', 'safety-policy']);

// One fixed palette, so an entity keeps the same mascot in every month.
const MASCOT_COLORS = ['#FF7A59', '#FFC83D', '#7FD8BE', '#8EC5FF', '#C9A7FF'];

export type MascotKind = 'lab' | 'org';

export function entityKind(entity: string): MascotKind {
    if (ORGANIZATION_NAME.test(entity)) return 'org';
    const records = EVENTS.filter((event) => event.entity === entity);
    return records.length > 0 && records.every((event) => ORGANIZATION_CATEGORIES.has(event.category)) ? 'org' : 'lab';
}

function namespaceSvgIds(svg: string, suffix: string): string {
    const safeSuffix = suffix.replace(/[^a-zA-Z0-9_-]/g, '-').replace(/-+/g, '-');
    if (!safeSuffix) return svg;
    const ids = new Map<string, string>();
    const namespaced = svg.replace(/(^|\s)id="([^"]+)"/g, (_match, prefix: string, id: string) => {
        const nextId = `${id}-${safeSuffix}`;
        ids.set(id, nextId);
        return `${prefix}id="${nextId}"`;
    });
    return [...ids].reduce(
        (result, [id, nextId]) => result
            .replaceAll(`url(#${id})`, `url(#${nextId})`)
            .replaceAll(`href="#${id}"`, `href="#${nextId}"`),
        namespaced,
    );
}

export function mascotSvg(
    entity: string,
    size: number,
    opts: { history?: boolean; idSuffix?: string; motion?: 'auto' | 'off' } = {},
): string {
    const kind = opts.history ? 'history' : entityKind(entity);
    const pool = kind === 'history' ? BLOOM_POOL : kind === 'org' ? DOODLES_POOL : BLOCKS_POOL;
    const variant = kind === 'history' ? 'bloom' : kind === 'org' ? 'doodles' : 'blocks';
    const svg = renderSvgFromPool(pool, { name: entity, variant, size, colors: MASCOT_COLORS, motion: opts.motion ?? 'off', title: false });
    const screenSvg = opts.motion === 'auto'
        ? svg.replaceAll('@media (prefers-reduced-motion:no-preference)', '@media screen and (prefers-reduced-motion:no-preference)')
        : svg;
    return opts.idSuffix ? namespaceSvgIds(screenSvg, opts.idSuffix) : screenSvg;
}
