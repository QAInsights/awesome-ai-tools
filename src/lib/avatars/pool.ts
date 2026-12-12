import {
    ALL_AVATARS,
    renderSvgFromPool,
    type CompiledAvatar,
} from '@winkfold/avatars/core';
import { ROBOTS, robotSvg, type Robot } from 'robo-mascots';

export type AvatarMotion = 'off' | 'hover' | 'idle';
export type AvatarEntry = { id: string; file: string; kind: 'robot' | 'winkfold'; name: string };

type WinkfoldPack = 'blocks' | 'doodles' | 'bloom';

const WINKFOLD_FACES: readonly { pack: WinkfoldPack; slug: string }[] = [
    { pack: 'blocks', slug: 'bright-eyed' },
    { pack: 'blocks', slug: 'side-eye-smirk' },
    { pack: 'blocks', slug: 'manic-glee' },
    { pack: 'blocks', slug: 'mischievous-plot' },
    { pack: 'blocks', slug: 'zen-bliss' },
    { pack: 'blocks', slug: 'shy-glance' },
    { pack: 'blocks', slug: 'wink-swagger' },
    { pack: 'blocks', slug: 'cheeky-bleb' },
    { pack: 'blocks', slug: 'ecstatic-pop' },
    { pack: 'blocks', slug: 'snooze-drift' },
    { pack: 'doodles', slug: 'winking' },
    { pack: 'doodles', slug: 'sparkling' },
    { pack: 'doodles', slug: 'starry-grin' },
    { pack: 'doodles', slug: 'smirking' },
    { pack: 'doodles', slug: 'blissful' },
    { pack: 'doodles', slug: 'beaming' },
    { pack: 'doodles', slug: 'laughing-tear' },
    { pack: 'doodles', slug: 'sunglasses' },
    { pack: 'doodles', slug: 'heart-eyes' },
    { pack: 'doodles', slug: 'shy' },
    { pack: 'doodles', slug: 'tongue-out' },
    { pack: 'bloom', slug: 'chuckle' },
    { pack: 'bloom', slug: 'peeking' },
    { pack: 'bloom', slug: 'wink' },
    { pack: 'bloom', slug: 'smirk' },
    { pack: 'bloom', slug: 'giddy' },
    { pack: 'bloom', slug: 'drowsy' },
];

const MASCOT_COLORS = ['#FF7A59', '#FFC83D', '#7FD8BE', '#8EC5FF', '#C9A7FF'] as const;
const compiledById = new Map<string, CompiledAvatar>(ALL_AVATARS.map((avatar) => [avatar.id, avatar] as const));
const winkfoldRendering = new Map<string, { compiled: CompiledAvatar; color: string }>();

const winkfoldEntries = WINKFOLD_FACES.map(({ pack, slug }, index) => {
    const id = `${pack}/${slug}`;
    const compiled = compiledById.get(id);
    if (!compiled) throw new Error(`Missing Winkfold avatar: ${id}`);
    winkfoldRendering.set(id, { compiled, color: MASCOT_COLORS[index % MASCOT_COLORS.length]! });
    return { id, file: id.replace('/', '-'), kind: 'winkfold' as const, name: compiled.name };
});

const robotEntries = ROBOTS.map((robot) => {
    const slug = robot.name.toLowerCase();
    return { id: `robot/${slug}`, file: `robot-${slug}`, kind: 'robot' as const, name: robot.name };
});

const robotById = new Map<string, Robot>(
    ROBOTS.map((robot) => [`robot/${robot.name.toLowerCase()}`, robot] as const),
);

export const AVATARS: readonly AvatarEntry[] = Object.freeze([...robotEntries, ...winkfoldEntries]);

function padWinkfoldViewBox(svg: string): string {
    const match = svg.match(/\bviewBox="([^"]+)"/);
    if (!match?.[1]) throw new Error('Winkfold avatar SVG is missing its viewBox.');

    const bounds = match[1].trim().split(/[\s,]+/).map(Number);
    if (
        bounds.length !== 4
        || bounds.some((value) => !Number.isFinite(value))
        || bounds[2]! <= 0
        || bounds[3]! <= 0
    ) {
        throw new Error(`Winkfold avatar SVG has an invalid viewBox: ${match[1]}`);
    }

    const [x, y, width, height] = bounds as [number, number, number, number];
    const paddedViewBox = [
        x - width / 8,
        y - height / 8,
        width * 1.25,
        height * 1.25,
    ].join(' ');

    return svg.replace(match[0], `viewBox="${paddedViewBox}"`);
}

export function avatarSvg(
    entry: AvatarEntry,
    size: number,
    opts: { motion?: AvatarMotion; idPrefix?: string } = {},
): string {
    const motion = opts.motion ?? 'off';
    if (entry.kind === 'robot') {
        const robot = robotById.get(entry.id);
        if (!robot) throw new Error(`Unknown robot avatar: ${entry.id}`);
        return robotSvg(robot, { size, idPrefix: opts.idPrefix })
            .replace('<svg ', `<svg data-mascot="${robot.name.toLowerCase()}" data-wf-motion="${motion}" `);
    }

    const rendering = winkfoldRendering.get(entry.id);
    if (!rendering) throw new Error(`Unknown Winkfold avatar: ${entry.id}`);
    const svg = renderSvgFromPool([rendering.compiled], {
        name: entry.id,
        variant: rendering.compiled.pack,
        size,
        colors: [rendering.color],
        motion: motion === 'idle' ? 'always' : motion,
        title: false,
        idPrefix: opts.idPrefix,
    });
    return padWinkfoldViewBox(svg).replace('<svg ', `<svg data-mascot="${entry.file}" `);
}
