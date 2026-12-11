import { EVENTS } from './data';
import { ROBOTS, robotSvg, type Robot } from './robots';

const ORGANIZATION_NAME = /\b(government|university|universit[eé]|union|nations|commission|parliament|senate|congress|council|ministry|municipality|white house|department|republic|foundation|agency|administration|unesco|itu|ieee|acm|summit|conference|report|forum|association|expo|fest|indaba|indabax)\b/i;
const ORGANIZATION_CATEGORIES = new Set(['conference', 'safety-policy']);

export type MascotKind = 'lab' | 'org';

export function entityKind(entity: string): MascotKind {
    if (ORGANIZATION_NAME.test(entity)) return 'org';
    const records = EVENTS.filter((event) => event.entity === entity);
    return records.length > 0 && records.every((event) => ORGANIZATION_CATEGORIES.has(event.category)) ? 'org' : 'lab';
}

function slug(entity: string): string {
    return entity.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-');
}

function hashEntity(entity: string): number {
    let hash = 0x811c9dc5;
    for (const byte of new TextEncoder().encode(entity)) {
        hash = Math.imul(hash ^ byte, 0x01000193);
    }
    return hash >>> 0;
}

export function robotFor(entity: string): Robot {
    return ROBOTS[hashEntity(entity) % ROBOTS.length]!;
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
    opts: { idSuffix?: string; motion?: 'off' | 'hover' } = {},
): string {
    const svg = robotSvg(robotFor(entity), size, `rb-${slug(entity)}`)
        .replace('<svg ', `<svg data-wf-motion="${opts.motion ?? 'off'}" `);
    return opts.idSuffix ? namespaceSvgIds(svg, opts.idSuffix) : svg;
}
