import { describe, expect, test } from 'bun:test';
import { EVENTS, YEAR } from './data';
import { yearCrew } from './event-pages';
import { AVATARS } from '../avatars/pool';
import { avatarFor, entityKind, mascotSlot, mascotSvg, predictionMascotSvg } from './mascot';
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
        const avatar = avatarFor('OpenAI');
        expect(mascotSvg('OpenAI', 48)).toBe(mascotSvg('OpenAI', 48));
        expect(mascotSvg('OpenAI', 48)).toContain('width="48"');
        expect(mascotSvg('OpenAI', 48)).toContain(`data-mascot="${avatar.kind === 'robot' ? avatar.name.toLowerCase() : avatar.file}"`);
        expect(mascotSvg('OpenAI', 48)).toContain('data-wf-motion="off"');
        expect(mascotSvg('OpenAI', 48, { motion: 'hover' })).toContain('data-wf-motion="hover"');
        expect(mascotSvg('OpenAI', 48, { motion: 'idle' })).toContain(
            avatar.kind === 'robot' ? 'data-wf-motion="idle"' : 'data-wf-motion="always"',
        );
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

    test('assigns stable, distinct avatars to the year crew', () => {
        expect(ROBOTS).toHaveLength(32);
        expect(ROBOTS.map((robot) => robot.name)).toEqual([
            'Bell', 'Dome', 'Leaf', 'Star', 'Drop', 'Hex', 'Shield', 'Bloom', 'Capsule', 'Telly', 'Cog', 'Cloud',
            'Arc', 'Crate', 'Cam', 'Bean', 'Comet', 'Cat', 'Dog', 'Rabbit', 'Hamster', 'Fox', 'Bear', 'Owl', 'Panda', 'Lion', 'Peacock',
            'Arch', 'Block', 'Reel', 'Pebble', 'Kettle',
        ]);
        expect(ROBOTS.slice(0, 5).map((robot) => robot.name)).toEqual(['Bell', 'Dome', 'Leaf', 'Star', 'Drop']);
        expect(new Set(ROBOTS.map((robot) => robot.name)).size).toBe(32);
        expect(new Set(ROBOTS.map((robot) => robot.color)).size).toBe(32);
        expect(AVATARS).toHaveLength(50);
        expect(AVATARS.filter((avatar) => avatar.kind === 'robot')).toHaveLength(32);
        expect(AVATARS.filter((avatar) => avatar.kind === 'winkfold')).toHaveLength(18);
        expect(AVATARS.slice(0, ROBOTS.length).map((avatar) => avatar.name)).toEqual(ROBOTS.map((robot) => robot.name));

        const crew = yearCrew(EVENTS, YEAR)
            .sort((a, b) => mascotSlot(a.entity) - mascotSlot(b.entity));
        const firstCrew = crew.slice(0, 39).map(({ entity }) => avatarFor(entity));
        expect(firstCrew).toHaveLength(39);
        expect(new Set(firstCrew.map((avatar) => avatar.id)).size).toBe(39);
        expect(new Set(firstCrew.map((avatar) => avatar.kind))).toEqual(new Set(['robot', 'winkfold']));
        for (let start = 0; start < firstCrew.length; start += 10) {
            const row = firstCrew.slice(start, start + 10);
            expect(row.some((avatar) => avatar.kind === 'robot')).toBe(true);
            expect(row.some((avatar) => avatar.kind === 'winkfold')).toBe(true);
        }
        for (const { entity } of crew) {
            expect(avatarFor(entity)).toBe(avatarFor(entity));
        }

        const eventEntities = new Set(EVENTS.map((event) => event.entity));
        const assignmentCounts = new Map(AVATARS.map((avatar) => [avatar.id, 0]));
        for (const entity of eventEntities) {
            const avatar = avatarFor(entity);
            assignmentCounts.set(avatar.id, assignmentCounts.get(avatar.id)! + 1);
        }
        expect(Math.min(...assignmentCounts.values())).toBe(Math.floor(eventEntities.size / AVATARS.length));
        expect(Math.max(...assignmentCounts.values())).toBe(Math.ceil(eventEntities.size / AVATARS.length));
        expect(AVATARS).toContain(avatarFor('Unknown entity'));
        expect(mascotSlot('Unknown entity')).toBe(Infinity);
    });

    test('does not put every Winkfold face in the last eight crew slots', () => {
        const crew = yearCrew(EVENTS, YEAR)
            .sort((a, b) => mascotSlot(a.entity) - mascotSlot(b.entity))
            .slice(0, 39);
        const winkfoldSlots = crew
            .map(({ entity }, index) => ({ index, avatar: avatarFor(entity) }))
            .filter(({ avatar }) => avatar.kind === 'winkfold')
            .map(({ index }) => index);

        expect(winkfoldSlots.length).toBeGreaterThan(0);
        expect(winkfoldSlots.some((slot) => slot < crew.length - 8)).toBe(true);
    });

    test('keeps robot-assigned entity output identical to the legacy renderer', () => {
        const entity = [...new Set(EVENTS.map((event) => event.entity))]
            .find((name) => avatarFor(name).kind === 'robot')!;
        const avatar = avatarFor(entity);
        const robot = ROBOTS.find((item) => item.name === avatar.name)!;
        const key = entity.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-');
        const idPrefix = `rb-${key}`;
        const expected = robotSvg(robot, { size: 48, idPrefix })
            .replace('<svg ', `<svg data-mascot="${robot.name.toLowerCase()}" data-wf-motion="hover" `);

        expect(mascotSvg(entity, 48, { motion: 'hover' })).toBe(expected);
    });

    test('namespaces robot ids and renders a Winkfold mascot', () => {
        const robotEntity = [...new Set(EVENTS.map((event) => event.entity))]
            .find((name) => avatarFor(name).kind === 'robot')!;
        const winkfoldEntity = Array.from({ length: 1000 }, (_value, index) => `winkfold-test-${index}`)
            .find((name) => avatarFor(name).id === 'blocks/bright-eyed')!;

        const first = mascotSvg(robotEntity, 48, { idSuffix: 'first' });
        const second = mascotSvg(robotEntity, 48, { idSuffix: 'second' });
        const ids = (svg: string) => [...svg.matchAll(/(?:^|\s)id="([^"]+)"/g)].map((match) => match[1]);
        const references = (svg: string) => [...svg.matchAll(/url\(#([^)]+)\)/g)].map((match) => match[1]);

        expect(ids(first).length).toBeGreaterThan(0);
        expect(ids(first).every((id) => id?.endsWith('-first'))).toBe(true);
        expect(ids(second).every((id) => id?.endsWith('-second'))).toBe(true);
        expect(ids(first).some((id) => ids(second).includes(id))).toBe(false);
        expect(references(first).every((id) => ids(first).includes(id))).toBe(true);

        const winkfoldSvg = mascotSvg(winkfoldEntity, 48, { idSuffix: 'first' });
        expect(winkfoldSvg).toContain('data-wf-id="blocks/bright-eyed"');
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

});
