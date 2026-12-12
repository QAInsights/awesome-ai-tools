import { describe, expect, test } from 'bun:test';
import { ROBOTS, robotSvg } from 'robo-mascots';
import { avatarSrc, AVATAR_FILES } from '../../../js/avatar-pick.js';
import { GET as getAvatar, getStaticPaths } from '../../pages/avatars/[file].svg';
import { AVATARS, avatarSvg } from './pool';

describe('shared avatar pool', () => {
    test('keeps the 32 robots followed by the 27 friendly Winkfold faces in order', () => {
        expect(AVATARS).toHaveLength(59);
        expect(AVATARS.slice(0, ROBOTS.length).map((avatar) => avatar.file)).toEqual(
            ROBOTS.map((robot) => `robot-${robot.name.toLowerCase()}`),
        );
        expect(AVATARS.slice(ROBOTS.length).map((avatar) => avatar.id)).toEqual([
            'blocks/bright-eyed',
            'blocks/side-eye-smirk',
            'blocks/manic-glee',
            'blocks/mischievous-plot',
            'blocks/zen-bliss',
            'blocks/shy-glance',
            'blocks/wink-swagger',
            'blocks/cheeky-bleb',
            'blocks/ecstatic-pop',
            'blocks/snooze-drift',
            'doodles/winking',
            'doodles/sparkling',
            'doodles/starry-grin',
            'doodles/smirking',
            'doodles/blissful',
            'doodles/beaming',
            'doodles/laughing-tear',
            'doodles/sunglasses',
            'doodles/heart-eyes',
            'doodles/shy',
            'doodles/tongue-out',
            'bloom/chuckle',
            'bloom/peeking',
            'bloom/wink',
            'bloom/smirk',
            'bloom/giddy',
            'bloom/drowsy',
        ]);
        expect(new Set(AVATARS.map((avatar) => avatar.file)).size).toBe(59);
    });

    test('keeps home-row avatar files synchronized with the shared pool', () => {
        expect(AVATAR_FILES).toEqual(AVATARS.map((avatar) => avatar.file));
        expect(avatarSrc('OpenAI')).toBe(avatarSrc('OpenAI'));
        expect(AVATAR_FILES).toContain(avatarSrc('OpenAI').replace(/^\/avatars\/|\.svg$/g, ''));
    });

    test('prerenders each avatar as a standalone SVG route', async () => {
        expect(getStaticPaths().map(({ params }) => params.file)).toEqual(AVATARS.map((avatar) => avatar.file));
        const response = await getAvatar({ params: { file: 'blocks-bright-eyed' } } as never);

        expect(response.headers.get('Content-Type')).toBe('image/svg+xml; charset=utf-8');
        expect(await response.text()).toContain('data-mascot="blocks-bright-eyed"');
    });

    test('renders robot SVGs byte-for-byte through robo-mascots with the legacy attributes', () => {
        const robot = ROBOTS[0]!;
        const entry = AVATARS.find((avatar) => avatar.id === `robot/${robot.name.toLowerCase()}`)!;
        const expected = robotSvg(robot, { size: 48, idPrefix: 'rb-test-entity' })
            .replace('<svg ', '<svg data-mascot="bell" data-wf-motion="hover" ');

        expect(avatarSvg(entry, 48, { motion: 'hover', idPrefix: 'rb-test-entity' })).toBe(expected);
    });

    test('pads each Winkfold viewBox without changing its rendered dimensions', () => {
        const bloom = AVATARS.find((avatar) => avatar.id === 'bloom/chuckle')!;
        const blocks = AVATARS.find((avatar) => avatar.id === 'blocks/bright-eyed')!;
        const svg = avatarSvg(bloom, 48, { motion: 'idle', idPrefix: 'wf-test' });
        const blocksSvg = avatarSvg(blocks, 48);

        expect(svg).toContain('data-mascot="bloom-chuckle"');
        expect(svg).toContain('data-wf-motion="always"');
        expect(svg).toContain('viewBox="-16 -16 160 160"');
        expect(svg).toContain('width="48"');
        expect(svg).toContain('height="48"');
        expect(svg).toContain('id="wf-test-edge"');
        expect(blocksSvg).toContain('viewBox="-25 -25 250 250"');
        expect(blocksSvg).toContain('width="48"');
        expect(blocksSvg).toContain('height="48"');
        expect(avatarSvg(bloom, 48, { motion: 'off' })).toContain('data-wf-motion="off"');
        expect(avatarSvg(bloom, 48, { motion: 'hover' })).toContain('data-wf-motion="hover"');
    });
});
