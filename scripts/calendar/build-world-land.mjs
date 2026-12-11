import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_land.geojson';
const here = dirname(fileURLToPath(import.meta.url));
const output = resolve(here, '../../src/assets/calendar/world-land.svg');
const scale = 1000 / 360;

function clipLatitude(points, limit, keepAbove) {
    const inside = ([, lat]) => keepAbove ? lat >= limit : lat <= limit;
    const intersection = (from, to) => {
        const ratio = (limit - from[1]) / (to[1] - from[1]);
        return [from[0] + ratio * (to[0] - from[0]), limit];
    };
    const clipped = [];

    for (let index = 0; index < points.length; index++) {
        const current = points[index];
        const previous = points[(index + points.length - 1) % points.length];
        const currentInside = inside(current);
        const previousInside = inside(previous);
        if (currentInside) {
            if (!previousInside) clipped.push(intersection(previous, current));
            clipped.push(current);
        } else if (previousInside) {
            clipped.push(intersection(previous, current));
        }
    }

    return clipped;
}

function pathForPolygon(rings) {
    return rings.map((ring) => {
    const closed = ring.length > 1 &&
        ring[0][0] === ring.at(-1)[0] &&
        ring[0][1] === ring.at(-1)[1];
        const sourcePoints = closed ? ring.slice(0, -1) : ring;
        let points = sourcePoints.map(([lon, lat]) => [lon, Math.min(83, lat)]);
        points = clipLatitude(points, -58, true);
        if (points.length < 3) return '';
        return `${points.map(([lon, lat], index) => {
            const x = ((lon + 180) * scale).toFixed(1);
            const y = ((83 - lat) * scale).toFixed(1);
            return `${index ? 'L' : 'M'}${x} ${y}`;
        }).join(' ')}Z`;
    }).filter(Boolean).join('');
}

const response = await fetch(source, { headers: { 'user-agent': 'awesome-ai-tools-calendar-asset-builder' } });
if (!response.ok) throw new Error(`Natural Earth request failed: ${response.status} ${response.statusText}`);
const geojson = await response.json();
const paths = geojson.features.flatMap((feature) => {
    const geometry = feature.geometry;
    if (!geometry) return [];
    const polygons = geometry.type === 'Polygon'
        ? [geometry.coordinates]
        : geometry.type === 'MultiPolygon'
            ? geometry.coordinates
            : [];
    return polygons.map(pathForPolygon).filter(Boolean);
});
const land = paths.map((path) => `<path d="${path}" fill-rule="evenodd"/>`).join('\n');
const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="392" viewBox="0 0 1000 392">
<!-- Natural Earth 1:110m land data; public domain. https://www.naturalearthdata.com/ -->
<defs><pattern id="land-dots" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="#1B1A2E" fill-opacity=".3"/></pattern></defs>
<g fill="#1B1A2E" fill-opacity=".04">${land}</g>
<g fill="url(#land-dots)">${land}</g>
</svg>
`;

await mkdir(dirname(output), { recursive: true });
await writeFile(output, svg);
console.log(`Wrote ${output} (${paths.length} land polygons)`);
