type Point = readonly [number, number];
type EyeKind = 'single' | 'pair' | 'line' | 'happy' | 'round' | 'wink' | 'tall' | 'sleepy' | 'dots';
type Visor = readonly [number, number, number, number, number];

export interface Robot {
    name: string;
    color: string;
    alt?: string;
    body: string;
    back?: string;
    backDeco?: string;
    deco?: string;
    inset?: string;
    c: Point;
    visor: Visor;
    eyes: EyeKind;
    dots?: Point;
    pill?: readonly [number, number, number, number, number?];
    slot?: readonly [number, number, number, number];
    bar?: readonly [number, number, number, number, number];
    screws?: readonly Point[];
    classic?: boolean;
}

const rr = (x: number, y: number, w: number, h: number, r: number) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/>`;
const poly = (pts: string) => `<polygon points="${pts}"/>`;
const circ = (cx: number | string, cy: number | string, r: number) => `<circle cx="${cx}" cy="${cy}" r="${r}"/>`;
const gearTeeth = (cx: number, cy: number, R: number, n: number) =>
    Array.from({ length: n }, (_, i) =>
        `<rect x="${cx - 13}" y="${cy - R - 12}" width="26" height="26" rx="6" transform="rotate(${(360 / n) * i} ${cx} ${cy})"/>`,
    ).join('');
const scallops = (cx: number, cy: number, R: number, n: number, r: number) =>
    Array.from({ length: n }, (_, i) => {
        const a = (2 * Math.PI * i) / n - Math.PI / 2;
        return circ((cx + R * Math.cos(a)).toFixed(1), (cy + R * Math.sin(a)).toFixed(1), r);
    }).join('');

function mix(hex: string, t: number): string {
    const n = Number.parseInt(hex.slice(1), 16);
    const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255];
    const f = (c: number) => Math.round(t >= 0 ? c + (255 - c) * t : c * (1 + t));
    return `#${[f(r), f(g), f(b)].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

const INK = '#1C1D24';
const whisk = (x1: number, y1: number, x2: number, y2: number) =>
    `<path d="M${x1},${y1} L${x2},${y2}" stroke="#C9CCD8" stroke-width="2.4" stroke-linecap="round" opacity="0.85"/>`;
const fan = () =>
    Array.from({ length: 7 }, (_, i) => {
        const a = -168 + i * 26;
        return `<ellipse cx="100" cy="62" rx="15" ry="38" transform="rotate(${a + 90} 100 118)"/>`;
    }).join('');
const fanSpots = () =>
    Array.from({ length: 7 }, (_, i) => {
        const a = (-168 + i * 26) * Math.PI / 180;
        const x = 100 + 72 * Math.cos(a);
        const y = 118 + 72 * Math.sin(a);
        return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="9.5" fill="#E9C46A"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="6" fill="#1460A8"/><circle cx="${(x - 1.5).toFixed(1)}" cy="${(y - 1.5).toFixed(1)}" r="2" fill="#8EE0FF"/>`;
    }).join('');

const BASE_ROBOTS: Robot[] = [
    { name: 'Bell', color: '#F5BF3C', body: '<path d="M60,150 C60,92 70,50 100,46 C130,50 140,92 140,150 L162,162 L38,162 Z"/>' + circ(100, 38, 9), inset: '<path d="M60,150 C60,92 70,50 100,46 C130,50 140,92 140,150 L162,162 L38,162 Z"/>', c: [100, 108], visor: [68, 86, 64, 46, 18], eyes: 'single', dots: [100, 146] },
    { name: 'Dome', color: '#8C7BF2', body: '<path d="M22,112 A78,72 0 0 1 178,112 Z"/>' + rr(56, 100, 88, 66, 22), inset: '<path d="M22,112 A78,72 0 0 1 178,112 Z"/>', c: [100, 90], visor: [46, 70, 108, 46, 20], eyes: 'pair', dots: [100, 140] },
    { name: 'Leaf', color: '#38B865', body: '<path d="M38,162 C38,82 88,40 170,34 C166,112 124,162 38,162 Z"/>', c: [104, 100], visor: [58, 84, 82, 48, 20], eyes: 'pair', dots: [92, 148] },
    { name: 'Star', color: '#B85F3E', body: poly('100.0,24.0 131.7,64.3 179.9,82.0 151.4,124.7 149.4,176.0 100.0,162.0 50.6,176.0 48.6,124.7 20.1,82.0 68.3,64.3'), c: [100, 108], visor: [64, 86, 72, 40, 16], eyes: 'round', dots: [100, 140] },
    { name: 'Drop', color: '#EC5230', body: '<path d="M100,28 C130,68 162,98 162,124 A62,62 0 0 1 38,124 C38,98 70,68 100,28 Z"/>', c: [100, 120], visor: [58, 100, 84, 50, 22], eyes: 'line', dots: [100, 166] },
    { name: 'Hex', color: '#17AFA6', body: poly('100,30 162,66 162,138 100,174 38,138 38,66'), c: [100, 102], visor: [52, 80, 96, 50, 18], eyes: 'happy', dots: [100, 146] },
    { name: 'Shield', color: '#2F6BE0', body: '<path d="M36,44 L164,44 L164,104 C164,140 136,162 100,174 C64,162 36,140 36,104 Z"/>', c: [100, 104], visor: [50, 70, 100, 54, 20], eyes: 'round', dots: [100, 140] },
    { name: 'Bloom', color: '#E0478F', body: circ(100, 104, 58) + scallops(100, 104, 58, 9, 22), inset: circ(100, 104, 60), c: [100, 104], visor: [58, 82, 84, 46, 20], eyes: 'wink', dots: [100, 142] },
    { name: 'Capsule', color: '#96C52B', body: rr(56, 50, 88, 124, 44) + '<rect x="96" y="26" width="8" height="30" rx="4"/>' + circ(100, 24, 9), inset: rr(56, 50, 88, 124, 44), c: [100, 112], visor: [66, 80, 68, 70, 26], eyes: 'tall', dots: [100, 160] },
    { name: 'Telly', color: '#FF8A1C', body: rr(30, 62, 140, 100, 22) + '<path d="M80,64 L60,30" stroke-width="7"/><path d="M120,64 L144,26" stroke-width="7"/>' + circ(60, 28, 8) + circ(144, 24, 8) + rr(52, 158, 22, 14, 5) + rr(126, 158, 22, 14, 5), inset: rr(30, 62, 140, 100, 22), c: [100, 112], visor: [44, 76, 112, 64, 18], eyes: 'pair', dots: [100, 152] },
    { name: 'Cog', color: '#6A7A9C', body: circ(100, 102, 60) + gearTeeth(100, 102, 60, 8), inset: circ(100, 102, 60), c: [100, 102], visor: [56, 80, 88, 44, 20], eyes: 'sleepy', dots: [100, 138] },
    { name: 'Cloud', color: '#F07F96', body: circ(70, 112, 40) + circ(110, 90, 46) + circ(148, 118, 32) + rr(36, 112, 128, 52, 26), inset: rr(36, 100, 128, 64, 30), c: [100, 120], visor: [60, 92, 92, 48, 20], eyes: 'dots', dots: [100, 152] },
    { name: 'Arc', color: '#4FB3F0', body: '<path d="M30,170 L30,100 A70,70 0 0 1 170,100 L170,170 L132,170 L132,124 A32,32 0 0 0 68,124 L68,170 Z"/>', c: [100, 100], visor: [64, 46, 72, 38, 17], eyes: 'pair', screws: [[49, 156], [151, 156]] },
    { name: 'Crate', color: '#7A3E8E', body: rr(36, 50, 128, 112, 18) + rr(20, 86, 20, 38, 7) + rr(160, 86, 20, 38, 7), inset: rr(36, 50, 128, 112, 18), c: [100, 106], visor: [52, 76, 96, 56, 18], eyes: 'round', pill: [78, 60, 44, 7], screws: [[50, 148], [150, 148]] },
    { name: 'Cam', color: '#2F7A4F', body: rr(28, 66, 144, 94, 20) + rr(110, 40, 48, 32, 10), inset: rr(28, 66, 144, 94, 20), c: [100, 113], visor: [44, 82, 112, 58, 20], eyes: 'pair', pill: [120, 50, 28, 6], screws: [[42, 150], [158, 150]] },
    { name: 'Bean', color: '#D8B48A', body: '<path d="M40,98 C40,52 84,40 104,62 C124,40 168,52 166,100 C164,148 128,166 102,166 C72,166 40,146 40,98 Z"/>', c: [103, 108], visor: [56, 88, 94, 50, 20], eyes: 'sleepy', screws: [[62, 152], [144, 152]] },
    { name: 'Comet', color: '#C2223F', body: circ(118, 98, 54) + '<path d="M80,72 C52,92 36,128 22,168 C54,144 78,132 94,132 Z"/>', inset: circ(118, 98, 54), c: [118, 98], visor: [82, 72, 72, 52, 22], eyes: 'line', pill: [104, 54, 28, 6] },
];

const ANIMALS: Robot[] = [
    {
        name: 'Cat', color: '#2E3140', body: rr(42, 70, 116, 96, 44) + poly('46,96 52,32 94,66') + poly('154,96 148,32 106,66'), inset: rr(42, 70, 116, 96, 44), c: [100, 118],
        deco: `<polygon points="60,80 60,50 82,68" fill="#F28FB0" stroke="#F28FB0" stroke-width="4" stroke-linejoin="round" opacity="0.9"/><polygon points="140,80 140,50 118,68" fill="#F28FB0" stroke="#F28FB0" stroke-width="4" stroke-linejoin="round" opacity="0.9"/><path d="M94,142 L106,142 L100,149 Z" fill="#F28FB0" stroke="#F28FB0" stroke-width="3" stroke-linejoin="round"/>` + whisk(70, 146, 32, 140) + whisk(70, 153, 34, 158) + whisk(130, 146, 168, 140) + whisk(130, 153, 166, 158),
        visor: [58, 92, 84, 40, 18], eyes: 'pair',
    },
    {
        name: 'Dog', color: '#C68A52', alt: '#7E5232', back: '<path d="M60,58 C32,56 22,100 30,132 C36,150 58,146 64,124 Z"/><path d="M140,58 C168,56 178,100 170,132 C164,150 142,146 136,124 Z"/>', body: rr(50, 52, 100, 114, 44), c: [100, 108],
        deco: `<ellipse cx="100" cy="146" rx="30" ry="20" fill="${mix('#C68A52', 0.45)}"/><rect x="89" y="129" width="22" height="14" rx="7" fill="${INK}"/><rect x="93" y="131" width="8" height="4" rx="2" fill="#FFFFFF" opacity="0.35"/><path d="M92,152 Q100,158 108,152" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`,
        visor: [60, 76, 80, 44, 18], eyes: 'round',
    },
    {
        name: 'Rabbit', color: '#F5CFDA', body: circ(100, 126, 52) + rr(62, 16, 28, 86, 14) + rr(110, 16, 28, 86, 14), inset: circ(100, 126, 52), c: [100, 126],
        deco: `<rect x="69" y="26" width="14" height="62" rx="7" fill="#EE8AA8"/><rect x="117" y="26" width="14" height="62" rx="7" fill="#EE8AA8"/><ellipse cx="100" cy="150" rx="7" ry="5" fill="#E06A90"/><rect x="94" y="156" width="12" height="11" rx="3" fill="#FFFFFF" stroke="${mix('#F5CFDA', -0.25)}" stroke-width="1.4"/><path d="M100,156 L100,167" stroke="${mix('#F5CFDA', -0.25)}" stroke-width="1.4"/>`,
        visor: [60, 102, 80, 40, 18], eyes: 'pair',
    },
    {
        name: 'Hamster', color: '#EBC08A', body: circ(100, 112, 62) + circ(52, 60, 17) + circ(148, 60, 17), inset: circ(100, 112, 62), c: [100, 112],
        deco: `<circle cx="52" cy="60" r="9" fill="#F2A7B5"/><circle cx="148" cy="60" r="9" fill="#F2A7B5"/><ellipse cx="100" cy="150" rx="40" ry="22" fill="#FFF3E2"/><ellipse cx="62" cy="138" rx="12" ry="8" fill="#F49CAE" opacity="0.6"/><ellipse cx="138" cy="138" rx="12" ry="8" fill="#F49CAE" opacity="0.6"/><circle cx="100" cy="140" r="5" fill="#E06A90"/><path d="M92,148 Q100,154 108,148" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>`,
        visor: [62, 86, 76, 40, 18], eyes: 'dots',
    },
    {
        name: 'Fox', color: '#E5652E', body: '<path d="M40,66 L60,26 L86,62 L114,62 L140,26 L160,66 C166,106 138,146 100,170 C62,146 34,106 40,66 Z"/>', c: [100, 98],
        deco: `<polygon points="54,62 61,40 74,58" fill="${mix('#E5652E', -0.5)}" stroke="${mix('#E5652E', -0.5)}" stroke-width="4" stroke-linejoin="round"/><polygon points="146,62 139,40 126,58" fill="${mix('#E5652E', -0.5)}" stroke="${mix('#E5652E', -0.5)}" stroke-width="4" stroke-linejoin="round"/><path d="M46,108 C70,114 90,128 100,166 C110,128 130,114 154,108 C148,136 126,158 100,170 C74,158 52,136 46,108 Z" fill="#FFF4EA"/><ellipse cx="100" cy="160" rx="7" ry="5" fill="${INK}"/>`,
        visor: [58, 72, 84, 40, 18], eyes: 'happy',
    },
    {
        name: 'Bear', color: '#6B4A35', body: circ(100, 112, 58) + circ(50, 62, 21) + circ(150, 62, 21), inset: circ(100, 112, 58), c: [100, 112],
        deco: `<circle cx="50" cy="62" r="10" fill="${mix('#6B4A35', 0.35)}"/><circle cx="150" cy="62" r="10" fill="${mix('#6B4A35', 0.35)}"/><ellipse cx="100" cy="146" rx="27" ry="18" fill="${mix('#6B4A35', 0.45)}"/><ellipse cx="100" cy="139" rx="10" ry="6.5" fill="${INK}"/><path d="M100,145 L100,152 M92,153 Q100,158 108,153" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>`,
        visor: [58, 84, 84, 42, 18], eyes: 'round',
    },
    {
        name: 'Owl', color: '#2D3E6E', body: '<path d="M44,56 L72,74 L100,66 L128,74 L156,56 L154,120 C154,152 130,172 100,172 C70,172 46,152 46,120 Z"/>', c: [100, 116],
        deco: [138, 150, 162].map((y, i) => [-1, 1].map((d) => `<path d="M${100 + d * 14 - 8 + (i % 2) * d * 6},${y} q8,6 16,0" fill="none" stroke="${mix('#2D3E6E', 0.4)}" stroke-width="2.4" stroke-linecap="round"/>`).join('')).join('') + `<polygon points="93,132 107,132 100,144" fill="#F5BF3C" stroke="#F5BF3C" stroke-width="3" stroke-linejoin="round"/>`,
        visor: [50, 80, 100, 46, 23], eyes: 'round',
    },
    {
        name: 'Panda', color: '#F1F0EC', alt: '#24252D', back: circ(52, 62, 20) + circ(148, 62, 20), body: circ(100, 114, 58), c: [100, 114],
        deco: `<ellipse cx="72" cy="112" rx="27" ry="21" transform="rotate(-22 72 112)" fill="#24252D"/><ellipse cx="128" cy="112" rx="27" ry="21" transform="rotate(22 128 112)" fill="#24252D"/><ellipse cx="100" cy="142" rx="9" ry="6" fill="#24252D"/><path d="M100,147 L100,152 M93,154 Q100,159 107,154" fill="none" stroke="#24252D" stroke-width="2.6" stroke-linecap="round"/>`,
        visor: [68, 96, 64, 30, 14], eyes: 'pair',
    },
    {
        name: 'Lion', color: '#E6A93E', alt: '#A9561A', back: circ(100, 110, 62) + scallops(100, 110, 64, 12, 17), body: circ(100, 112, 50), c: [100, 112],
        deco: `<ellipse cx="100" cy="142" rx="24" ry="15" fill="${mix('#E6A93E', 0.45)}"/><polygon points="92,132 108,132 100,140" fill="${INK}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M100,141 L100,147 M93,149 Q100,153 107,149" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>`,
        visor: [64, 90, 72, 36, 16], eyes: 'happy',
    },
    {
        name: 'Peacock', color: '#0F6E8C', alt: '#1F8F62', back: fan(), backDeco: fanSpots(), body: '<path d="M100,62 C130,62 144,94 144,126 C144,156 124,174 100,174 C76,174 56,156 56,126 C56,94 70,62 100,62 Z"/>', c: [100, 122],
        deco: [[86, 36], [100, 30], [114, 36]].map(([x, y]) => `<path d="M100,62 L${x},${y + 6}" stroke="${mix('#0F6E8C', -0.2)}" stroke-width="2.4"/><circle cx="${x}" cy="${y}" r="5" fill="#E9C46A"/><circle cx="${x}" cy="${y}" r="2.6" fill="#1460A8"/>`).join('') + `<polygon points="94,140 106,140 100,151" fill="#E9C46A" stroke="#E9C46A" stroke-width="3" stroke-linejoin="round"/>`,
        visor: [66, 94, 68, 40, 18], eyes: 'wink',
    },
];

export const ORIGINALS: Robot[] = [
    { name: 'Arch', color: '#5ED3B0', classic: true, body: '<path d="M52,100 A58,58 0 0 1 168,100 L168,128 L140,128 L140,160 L24,160 L24,132 L52,132 Z"/>', c: [104, 110], visor: [80, 76, 62, 58, 18], eyes: 'single', pill: [93, 60, 36, 7], screws: [[36, 148], [158, 116]] },
    { name: 'Block', color: '#4B4FD6', classic: true, body: poly('38,48 62,48 62,34 138,34 138,48 162,48 166,52 166,138 140,168 60,168 34,138 34,52'), c: [100, 104], visor: [46, 82, 108, 62, 22], eyes: 'pair', pill: [72, 60, 56, 9], screws: [[48, 58], [152, 58]] },
    { name: 'Reel', color: '#8A9A3B', classic: true, body: poly('26,52 146,40 148,78 180,54 176,150 148,124 150,160 30,166'), c: [96, 104], visor: [38, 74, 96, 58, 20], eyes: 'pair', slot: [140, 86, 7, 34], screws: [[36, 64]] },
    { name: 'Pebble', color: '#A08C7D', classic: true, body: '<path d="M40,84 C40,52 70,44 110,44 C150,44 172,60 172,98 C172,138 154,162 110,163 C64,164 38,142 40,84 Z"/>', c: [106, 104], visor: [56, 82, 100, 58, 20], eyes: 'pair', pill: [78, 62, 46, 7, -6], screws: [[50, 128], [162, 112]] },
    { name: 'Kettle', color: '#FF7A59', classic: true, body: '<path d="M78,44 C112,44 122,70 150,80 L182,92 Q190,100 182,108 L150,120 C122,130 112,156 78,156 A56,56 0 0 1 78,44 Z"/>', c: [96, 100], visor: [42, 64, 74, 72, 28], eyes: 'line', bar: [122, 95, 46, 7, -8], screws: [[176, 100]] },
];

export const ROBOTS: Robot[] = [...BASE_ROBOTS, ...ANIMALS, ...ORIGINALS];

interface EyeRender {
    markup: string;
    clipPath: string;
}

function eyes(kind: EyeKind, [vx, vy, vw, vh]: Visor, id: string): EyeRender {
    const cx = vx + vw / 2;
    const cy = vy + vh / 2;
    let shapes = '';
    let strokes = '';
    const sq = (x: number, y: number, w: number, h: number) =>
        `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${(Math.min(w, h) * 0.32).toFixed(1)}"/>`;
    const arc = (x: number, y: number, r: number) =>
        `<path d="M${x - r},${y + r * 0.35} Q${x},${y - r * 1.05} ${x + r},${y + r * 0.35}" fill="none" stroke-linecap="round" stroke-width="${(vh * 0.13).toFixed(1)}"/>`;

    if (kind === 'pair') {
        let eh = vh * 0.64;
        let ew = eh * 0.94;
        let gap = vw * 0.05;
        const total = 2 * ew + gap;
        if (total > vw * 0.86) {
            const k = (vw * 0.86) / total;
            ew *= k;
            eh *= k;
            gap *= k;
        }
        shapes = sq(cx - gap / 2 - ew, cy - eh / 2, ew, eh) + sq(cx + gap / 2, cy - eh / 2, ew, eh);
    }
    if (kind === 'single') {
        const e = vh * 0.6;
        shapes = sq(cx - e / 2, cy - e / 2, e, e);
    }
    if (kind === 'tall') {
        const w = vh * 0.26;
        const h = vh * 0.58;
        shapes = sq(cx - w - 5, cy - h / 2, w, h) + sq(cx + 5, cy - h / 2, w, h);
    }
    if (kind === 'round') {
        const r = vh * 0.27;
        shapes = circ(cx - r - 6, cy, r) + circ(cx + r + 6, cy, r);
    }
    if (kind === 'dots') {
        const r = vh * 0.17;
        shapes = circ(cx - 20, cy, r) + circ(cx + 20, cy, r);
    }
    if (kind === 'line') shapes = sq(cx - vw * 0.3, cy + vh * 0.06, vw * 0.5, vh * 0.12);
    if (kind === 'sleepy') {
        const r = vh * 0.26;
        const h = (x: number) => `<path d="M${x - r},${cy - r * 0.2} A${r},${r} 0 0 0 ${x + r},${cy - r * 0.2} Z"/>`;
        shapes = h(cx - r - 7) + h(cx + r + 7);
    }
    if (kind === 'happy') {
        const r = vh * 0.24;
        strokes = arc(cx - r - 8, cy + 2, r) + arc(cx + r + 8, cy + 2, r);
    }
    if (kind === 'wink') {
        const e = vh * 0.56;
        const r = vh * 0.22;
        shapes = sq(cx - e - 6, cy - e / 2, e, e);
        strokes = arc(cx + r + 8, cy + 3, r);
    }

    return {
        markup: `
            <g class="rb-eyes">
                <g filter="url(#${id}-glow)" opacity="0.9"><g fill="#32BFFF">${shapes}</g><g stroke="#32BFFF">${strokes}</g></g>
                <g fill="url(#${id}-eye)">${shapes}</g><g stroke="#D4F7FF">${strokes}</g>
                ${shapes ? `<g clip-path="url(#${id}-eyeclip)"><rect x="${vx}" y="${vy}" width="${vw}" height="${vh}" fill="url(#${id}-dots)"/></g>` : ''}
            </g>`,
        clipPath: shapes ? `<clipPath id="${id}-eyeclip">${shapes}</clipPath>` : '',
    };
}

export function robotSvg(robot: Robot, size: number, idPrefix: string): string {
    const [vx, vy, vw, vh, vr] = robot.visor;
    const [cx, cy] = robot.c;
    const id = idPrefix;
    const bodyPaint = `fill="url(#${id}-body)" stroke="url(#${id}-body)" stroke-width="10" stroke-linejoin="round" stroke-linecap="round"`;
    const inset = robot.inset ?? robot.body;
    const speakerDots = robot.dots
        ? [-9, 0, 9].map((offset) =>
              `<circle cx="${robot.dots![0] + offset}" cy="${robot.dots![1]}" r="2.6" fill="${mix(robot.color, -0.45)}"/>`,
          ).join('')
        : '';
    const soft = robot.classic ? ` filter="url(#${id}-soft)"` : ' opacity="0.9"';
    const screws = (robot.screws ?? [])
        .map(([x, y]) => robot.classic
            ? `<circle cx="${x}" cy="${y}" r="3.6" fill="${mix(robot.color, -0.55)}"/><circle cx="${x - 0.8}" cy="${y - 0.8}" r="1.2" fill="${mix(robot.color, 0.3)}" opacity="0.7"/>`
            : `<circle cx="${x}" cy="${y}" r="3.2" fill="${mix(robot.color, -0.4)}"/><circle cx="${x - 0.8}" cy="${y - 0.8}" r="1.2" fill="${mix(robot.color, 0.4)}"/>`,
        )
        .join('');
    const pill = robot.pill
        ? `<rect x="${robot.pill[0]}" y="${robot.pill[1]}" width="${robot.pill[2]}" height="${robot.pill[3]}" rx="${robot.pill[3] / 2}" fill="#FFFFFF"${soft}${robot.pill[4] ? ` transform="rotate(${robot.pill[4]} ${robot.pill[0] + robot.pill[2] / 2} ${robot.pill[1]})"` : ''}/>`
        : '';
    const slot = robot.slot
        ? `<rect x="${robot.slot[0]}" y="${robot.slot[1]}" width="${robot.slot[2]}" height="${robot.slot[3]}" rx="3.5" fill="#FFFFFF"${soft}/>`
        : '';
    const bar = robot.bar
        ? `<rect x="${robot.bar[0]}" y="${robot.bar[1]}" width="${robot.bar[2]}" height="${robot.bar[3]}" rx="3.5" fill="#FFFFFF"${soft} transform="rotate(${robot.bar[4]} ${robot.bar[0]} ${robot.bar[1]})"/>`
        : '';
    const eyeRender = eyes(robot.eyes, robot.visor, id);

    return `<svg viewBox="0 0 200 200" width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg" data-mascot="${robot.name.toLowerCase()}" aria-hidden="true" focusable="false">
        <defs>
            <linearGradient id="${id}-body" x1="0" y1="0" x2="0.3" y2="1"><stop offset="0" stop-color="${mix(robot.color, 0.22)}"/><stop offset="0.55" stop-color="${robot.color}"/><stop offset="1" stop-color="${mix(robot.color, -0.2)}"/></linearGradient>
            <linearGradient id="${id}-visor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#262A33"/><stop offset="0.5" stop-color="#0B0D12"/><stop offset="1" stop-color="#030405"/></linearGradient>
            <radialGradient id="${id}-eye" cx="0.45" cy="0.42" r="0.7"><stop offset="0" stop-color="#FFFFFF"/><stop offset="0.45" stop-color="#E4FAFF"/><stop offset="0.8" stop-color="#8EE0FF"/><stop offset="1" stop-color="#3CB8F5"/></radialGradient>
            <pattern id="${id}-dots" width="3.2" height="3.2" patternUnits="userSpaceOnUse"><circle cx="1.6" cy="1.6" r="0.75" fill="#0A3A5C" opacity="0.28"/></pattern>
            <filter id="${id}-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5"/></filter>
            <filter id="${id}-soft" x="-50%" y="-200%" width="200%" height="500%"><feGaussianBlur in="SourceGraphic" stdDeviation="1.6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
            <filter id="${id}-shadow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="4"/></filter>
            <linearGradient id="${id}-alt" x1="0" y1="0" x2="0.3" y2="1"><stop offset="0" stop-color="${mix(robot.alt ?? mix(robot.color, -0.3), 0.18)}"/><stop offset="1" stop-color="${mix(robot.alt ?? mix(robot.color, -0.3), -0.18)}"/></linearGradient>
            <clipPath id="${id}-clip">${robot.body}</clipPath>
            ${eyeRender.clipPath}
        </defs>
        <g class="rb-body">
            <g transform="translate(0 6)" fill="#000" stroke="#000" stroke-width="10" stroke-linejoin="round" opacity="0.35" filter="url(#${id}-shadow)">${(robot.back ?? '') + robot.body}</g>
            ${robot.back ? `<g fill="url(#${id}-alt)" stroke="url(#${id}-alt)" stroke-width="10" stroke-linejoin="round" stroke-linecap="round">${robot.back}</g>` : ''}${robot.backDeco ?? ''}
            <g ${bodyPaint}>${robot.body}</g>
            <g fill="none" stroke="${mix(robot.color, -0.32)}" stroke-width="2.4" opacity="0.55" transform="translate(${cx} ${cy}) scale(0.88) translate(${-cx} ${-cy})">${inset}</g>
            <g fill="none" stroke="${mix(robot.color, 0.45)}" stroke-width="1.6" opacity="0.6" transform="translate(${cx} ${cy + 1.6}) scale(0.88) translate(${-cx} ${-cy})">${inset}</g>
            <g clip-path="url(#${id}-clip)"><ellipse cx="${cx - 30}" cy="${cy - 70}" rx="90" ry="40" fill="#FFFFFF" opacity="0.14"/></g>
            ${robot.deco ?? ''}
            <g class="rb-light">${speakerDots}${screws}${pill}${slot}${bar}</g>
            <rect x="${vx - 6}" y="${vy - 6}" width="${vw + 12}" height="${vh + 12}" rx="${vr + 6}" fill="${mix(robot.color, -0.3)}"/>
            <rect x="${vx - 6}" y="${vy - 6}" width="${vw + 12}" height="${vh + 12}" rx="${vr + 6}" fill="none" stroke="${mix(robot.color, 0.35)}" stroke-width="1.4" opacity="0.7"/>
            <rect x="${vx}" y="${vy}" width="${vw}" height="${vh}" rx="${vr}" fill="url(#${id}-visor)"/>
            <rect x="${vx + vr * 0.6}" y="${vy + 4}" width="${vw * 0.45}" height="${Math.max(4, vh * 0.1)}" rx="3" fill="#FFFFFF" opacity="0.1"/>
        </g>
        ${eyeRender.markup}
    </svg>`;
}
