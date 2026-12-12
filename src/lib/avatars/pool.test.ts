import { describe, expect, test } from 'bun:test';
import { ROBOTS, robotSvg } from 'robo-mascots';
import { AVATARS, avatarSvg } from './pool';

describe('shared avatar pool', () => {
    test('keeps the 32 robots followed by 18 Winkfold faces in order', () => {
        expect(AVATARS).toHaveLength(50);
        expect(AVATARS.slice(0, ROBOTS.length).map((avatar) => avatar.file)).toEqual(
            ROBOTS.map((robot) => `robot-${robot.name.toLowerCase()}`),
        );
        expect(AVATARS.slice(ROBOTS.length).map((avatar) => avatar.id)).toEqual([
            'blocks/bright-eyed',
            'blocks/manic-glee',
            'blocks/zen-bliss',
            'blocks/shy-glance',
            'blocks/wink-swagger',
            'blocks/cheeky-bleb',
            'blocks/ecstatic-pop',
            'blocks/snooze-drift',
            'doodles/winking',
            'doodles/sparkling',
            'doodles/starry-grin',
            'doodles/blissful',
            'doodles/beaming',
            'doodles/laughing-tear',
            'doodles/sunglasses',
            'doodles/heart-eyes',
            'doodles/shy',
            'doodles/tongue-out',
        ]);
        expect(AVATARS.filter((avatar) => avatar.kind === 'winkfold')).toHaveLength(18);
        expect(new Set(AVATARS.map((avatar) => avatar.file)).size).toBe(50);
    });

    test('renders robot SVGs byte-for-byte through robo-mascots with the legacy attributes', () => {
        const robot = ROBOTS[0]!;
        const entry = AVATARS.find((avatar) => avatar.id === `robot/${robot.name.toLowerCase()}`)!;
        const expected = robotSvg(robot, { size: 48, idPrefix: 'rb-test-entity' })
            .replace('<svg ', '<svg data-mascot="bell" data-wf-motion="hover" ');

        expect(avatarSvg(entry, 48, { motion: 'hover', idPrefix: 'rb-test-entity' })).toBe(expected);
    });

    test('pads the Blocks viewBox without changing its rendered dimensions', () => {
        const blocks = AVATARS.find((avatar) => avatar.id === 'blocks/bright-eyed')!;
        const svg = avatarSvg(blocks, 48, { motion: 'idle', idPrefix: 'wf-test' });
        const blocksSvg = avatarSvg(blocks, 48);

        expect(svg).toContain('data-mascot="blocks-bright-eyed"');
        expect(svg).toContain('data-wf-motion="always"');
        expect(svg).toContain('viewBox="-25 -25 250 250"');
        expect(svg).toContain('width="48"');
        expect(svg).toContain('height="48"');
        expect(svg).toContain('data-wf-id="blocks/bright-eyed"');
        expect(blocksSvg).toContain('viewBox="-25 -25 250 250"');
        expect(blocksSvg).toContain('width="48"');
        expect(blocksSvg).toContain('height="48"');
        expect(avatarSvg(blocks, 48, { motion: 'off' })).toContain('data-wf-motion="off"');
        expect(avatarSvg(blocks, 48, { motion: 'hover' })).toContain('data-wf-motion="hover"');
    });
});
