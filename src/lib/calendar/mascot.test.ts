import { describe, expect, test } from 'bun:test';
import { EVENTS, YEAR } from './data';
import { yearCrew } from './event-pages';
import { entityKind, mascotSlot, mascotSvg, predictionMascotSvg, robotFor } from './mascot';
import { ROBOTS, robotSvg } from 'robo-mascots';

describe('calendar mascot art', () => {
    test('classifies labs and organizations', () => {
        for (const entity of ['OpenAI', 'DeepSeek', 'Mistral AI']) {
            expect(entityKind(entity)).toBe('lab');
        }
        for (const entity of [
            'Government of India',
            'United Nations',
            'NeurIPS',
            'Universite de Montreal',
            'IEEE/CVF',
            'The White House',
        ]) {
            expect(entityKind(entity)).toBe('org');
        }
    });

    test('renders deterministic SVGs with the requested motion contract', () => {
        expect(mascotSvg('OpenAI', 48)).toBe(mascotSvg('OpenAI', 48));
        expect(mascotSvg('OpenAI', 48)).toContain('width="48"');
        expect(mascotSvg('OpenAI', 48)).toContain(`data-mascot="${robotFor('OpenAI').name.toLowerCase()}"`);
        expect(mascotSvg('OpenAI', 48)).toContain('data-wf-motion="off"');
        expect(mascotSvg('OpenAI', 48, { motion: 'hover' })).toContain('data-wf-motion="hover"');
        expect(mascotSvg('OpenAI', 48, { motion: 'idle' })).toContain('data-wf-motion="idle"');
    });

    test('assigns nine distinct animal mascots to predictions in ascending ID order', () => {
        const ids = EVENTS.filter((event) => event.confidence === 'prediction').map((event) => event.id).sort();
        const animals = ROBOTS.filter((robot) => ['Cat', 'Dog', 'Rabbit', 'Hamster', 'Fox', 'Bear', 'Owl', 'Panda', 'Lion', 'Peacock'].includes(robot.name));
        const svgs = ids.map((id) => predictionMascotSvg(id, 48));
        const names = svgs.map((svg) => svg.match(/data-mascot="([^"]+)"/)?.[1]);

        expect(ids).toHaveLength(9);
        expect(names).toEqual(ids.map((_id, index) => animals[index % animals.length]!.name.toLowerCase()));
        expect(new Set(names).size).toBe(9);
        expect(svgs).toEqual(ids.map((id) => predictionMascotSvg(id, 48)));
    });

    test('defines thirty-two distinct robots and balances entity assignments', () => {
        expect(ROBOTS).toHaveLength(32);
        expect(ROBOTS.map((robot) => robot.name)).toEqual([
            'Bell', 'Dome', 'Leaf', 'Star', 'Drop', 'Hex', 'Shield', 'Bloom', 'Capsule', 'Telly', 'Cog', 'Cloud',
            'Arc', 'Crate', 'Cam', 'Bean', 'Comet', 'Cat', 'Dog', 'Rabbit', 'Hamster', 'Fox', 'Bear', 'Owl', 'Panda', 'Lion', 'Peacock',
            'Arch', 'Block', 'Reel', 'Pebble', 'Kettle',
        ]);
        expect(ROBOTS.slice(0, 5).map((robot) => robot.name)).toEqual(['Bell', 'Dome', 'Leaf', 'Star', 'Drop']);
        expect(new Set(ROBOTS.map((robot) => robot.name)).size).toBe(32);
        expect(new Set(ROBOTS.map((robot) => robot.color)).size).toBe(32);
        expect(robotFor('OpenAI')).toBe(robotFor('OpenAI'));

        const crew = yearCrew(EVENTS, YEAR)
            .sort((a, b) => mascotSlot(a.entity) - mascotSlot(b.entity));
        const crewCounts = new Map(ROBOTS.map((robot) => [robot.name, 0]));
        for (const { entity } of crew) {
            const name = robotFor(entity).name;
            crewCounts.set(name, crewCounts.get(name)! + 1);
        }
        const firstCrewRobots = crew.slice(0, Math.min(ROBOTS.length, crew.length));
        expect(new Set(firstCrewRobots.map(({ entity }) => robotFor(entity).name)).size).toBe(firstCrewRobots.length);
        expect(Math.max(...crewCounts.values())).toBeLessThanOrEqual(2);

        const assigned = new Set(EVENTS.map((event) => robotFor(event.entity).name));
        expect(assigned.size).toBe(ROBOTS.length);
        expect(ROBOTS).toContain(robotFor('Unknown entity'));
        expect(mascotSlot('Unknown entity')).toBe(Infinity);
    });

    test('renders each robot with grouped eyes and unique local ids', () => {
        for (const robot of ROBOTS) {
            const idPrefix = `test-${robot.name.toLowerCase()}`;
            const svg = robotSvg(robot, { size: 48, idPrefix });
            const ids = [...svg.matchAll(/(?:^|\s)id="([^"]+)"/g)].map((match) => match[1]!);
            const light = svg.match(/<g class="rb-light">(.*?)<\/g>/s)?.[1] ?? '';

            expect(svg).toContain('class="rb-eyes"');
            expect(svg).toContain(`id="${idPrefix}-alt"`);
            if (robot.dots) {
                expect(light).toContain(`cx="${robot.dots[0] - 9}" cy="${robot.dots[1]}" r="2.6"`);
                expect(light).toContain(`cx="${robot.dots[0]}" cy="${robot.dots[1]}" r="2.6"`);
                expect(light).toContain(`cx="${robot.dots[0] + 9}" cy="${robot.dots[1]}" r="2.6"`);
            }
            if (robot.pill) {
                const style = robot.classic ? `filter="url(#${idPrefix}-soft)"` : 'opacity="0.9"';
                expect(light).toContain(
                    `x="${robot.pill[0]}" y="${robot.pill[1]}" width="${robot.pill[2]}" height="${robot.pill[3]}" rx="${robot.pill[3] / 2}" fill="#FFFFFF" ${style}`,
                );
                if (robot.pill[4]) {
                    expect(light).toContain(`transform="rotate(${robot.pill[4]} ${robot.pill[0] + robot.pill[2] / 2} ${robot.pill[1]})"`);
                }
            }
            if (robot.slot) {
                const style = robot.classic ? `filter="url(#${idPrefix}-soft)"` : 'opacity="0.9"';
                expect(light).toContain(`x="${robot.slot[0]}" y="${robot.slot[1]}" width="${robot.slot[2]}" height="${robot.slot[3]}" rx="3.5" fill="#FFFFFF" ${style}`);
            }
            if (robot.bar) {
                const style = robot.classic ? `filter="url(#${idPrefix}-soft)"` : 'opacity="0.9"';
                expect(light).toContain(`x="${robot.bar[0]}" y="${robot.bar[1]}" width="${robot.bar[2]}" height="${robot.bar[3]}" rx="3.5" fill="#FFFFFF" ${style} transform="rotate(${robot.bar[4]} ${robot.bar[0]} ${robot.bar[1]})"`);
            }
            for (const [x, y] of robot.screws ?? []) {
                expect(light).toContain(robot.classic ? `cx="${x}" cy="${y}" r="3.6"` : `cx="${x}" cy="${y}" r="3.2"`);
                expect(light).toContain(`cx="${x - 0.8}" cy="${y - 0.8}" r="1.2"`);
                if (robot.classic) {
                    expect(light).toContain(`cx="${x - 0.8}" cy="${y - 0.8}" r="1.2" fill=`);
                    expect(light).toContain('opacity="0.7"');
                }
            }
            if (robot.back) {
                const shadow = svg.indexOf('<g transform="translate(0 6)"');
                const back = svg.indexOf(`<g fill="url(#${idPrefix}-alt)"`);
                const body = svg.indexOf(`<g fill="url(#${idPrefix}-body)"`);
                expect(shadow).toBeLessThan(back);
                expect(back).toBeLessThan(body);
            }
            if (robot.backDeco) {
                const back = svg.indexOf(`<g fill="url(#${idPrefix}-alt)"`);
                const backDeco = svg.indexOf(robot.backDeco);
                const body = svg.indexOf(`<g fill="url(#${idPrefix}-body)"`);
                expect(back).toBeLessThan(backDeco);
                expect(backDeco).toBeLessThan(body);
            }
            if (robot.deco) {
                const body = svg.indexOf('<g class="rb-body">');
                const deco = svg.indexOf(robot.deco);
                const lightGroup = svg.indexOf('<g class="rb-light">');
                expect(body).toBeLessThan(deco);
                expect(deco).toBeLessThan(lightGroup);
            }
            expect(new Set(ids).size).toBe(ids.length);
        }
    });

    test('suffixes SVG ids and their local references per rendered instance', () => {
        const first = mascotSvg('Government of India', 48, { idSuffix: 'first' });
        const second = mascotSvg('Government of India', 48, { idSuffix: 'second' });
        const ids = (svg: string) => [...svg.matchAll(/(?:^|\s)id="([^"]+)"/g)].map((match) => match[1]);

        expect(ids(first).length).toBeGreaterThan(1);
        expect(ids(first).every((id) => id?.endsWith('-first'))).toBe(true);
        expect(ids(second).every((id) => id?.endsWith('-second'))).toBe(true);
        expect(ids(first).some((id) => ids(second).includes(id))).toBe(false);
        expect(first).toContain(`url(#${ids(first)[1]})`);
    });
});
