import { EVENTS, YEAR } from './data';
import { ROBOTS, robotSvg, type Robot } from 'robo-mascots';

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

function compareEntities(a: string, b: string): number {
    return hashEntity(a) - hashEntity(b) || (a < b ? -1 : a > b ? 1 : 0);
}

const crewEntities = new Set(
    EVENTS
        .filter((event) =>
            (event.confidence === 'confirmed' || event.confidence === 'announced')
            && event.date?.startsWith(`${YEAR}-`),
        )
        .map((event) => event.entity),
);
const otherEntities = new Set(EVENTS.map((event) => event.entity));
const orderedEntities = [
    ...[...crewEntities].sort(compareEntities),
    ...[...otherEntities].filter((entity) => !crewEntities.has(entity)).sort(compareEntities),
];
const ENTITY_ROBOT_INDEX = new Map<string, number>();
const ENTITY_ASSIGNMENT_SLOT = new Map<string, number>();
for (const [slot, entity] of orderedEntities.entries()) {
    ENTITY_ROBOT_INDEX.set(entity, slot % ROBOTS.length);
    ENTITY_ASSIGNMENT_SLOT.set(entity, slot);
}

const ANIMAL_NAMES = new Set(['Cat', 'Dog', 'Rabbit', 'Hamster', 'Fox', 'Bear', 'Owl', 'Panda', 'Lion', 'Peacock']);
const PREDICTION_IDS = EVENTS
    .filter((event) => event.confidence === 'prediction')
    .map((event) => event.id)
    .sort();
const PREDICTION_ROBOTS = ROBOTS.filter((robot) => ANIMAL_NAMES.has(robot.name));

export function robotFor(entity: string): Robot {
    const index = ENTITY_ROBOT_INDEX.get(entity) ?? hashEntity(entity) % ROBOTS.length;
    return ROBOTS[index]!;
}

export function mascotSlot(entity: string): number {
    return ENTITY_ASSIGNMENT_SLOT.get(entity) ?? Infinity;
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

type MascotSvgOptions = { idSuffix?: string; motion?: 'off' | 'hover' | 'idle' };

function renderRobotSvg(
    robot: Robot,
    key: string,
    size: number,
    opts: MascotSvgOptions,
): string {
    const svg = robotSvg(robot, { size, idPrefix: `rb-${slug(key)}` })
        .replace('<svg ', `<svg data-mascot="${robot.name.toLowerCase()}" data-wf-motion="${opts.motion ?? 'off'}" `);
    return opts.idSuffix ? namespaceSvgIds(svg, opts.idSuffix) : svg;
}

export function mascotSvg(
    entity: string,
    size: number,
    opts: MascotSvgOptions = {},
): string {
    return renderRobotSvg(robotFor(entity), entity, size, opts);
}

export function predictionMascotSvg(
    predictionId: string,
    size: number,
    opts: MascotSvgOptions = {},
): string {
    const index = PREDICTION_IDS.indexOf(predictionId);
    if (index < 0) throw new Error(`Unknown prediction: ${predictionId}`);
    const robot = PREDICTION_ROBOTS[index % PREDICTION_ROBOTS.length];
    if (!robot) throw new Error('No animal mascots are available for predictions.');
    return renderRobotSvg(robot, predictionId, size, opts);
}
