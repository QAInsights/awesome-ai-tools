import { BLOOM_AVATARS, BLOCKS_AVATARS, DOODLES_AVATARS, renderSvgFromPool } from '@winkfold/avatars/core';
import QRCode from 'qrcode';
import { EVENTS } from './data';
import { INK } from './tokens';

const logoFiles = typeof import.meta.glob === 'function'
    ? import.meta.glob('../../assets/calendar/logos/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
    : {};
const stickerFiles = typeof import.meta.glob === 'function'
    ? import.meta.glob('../../assets/calendar/stickers/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
    : {};
const byName = (files: Record<string, string>) =>
    Object.fromEntries(Object.entries(files).map(([path, svg]) => [path.split('/').pop()!.replace('.svg', ''), svg]));
const LOGOS = byName(logoFiles);
const STICKERS = byName(stickerFiles);

/** Entity name in the dataset -> logo file. Anything not listed gets a monogram. */
const ENTITY_LOGO: Record<string, string> = {
    OpenAI: 'openai',
    Google: 'google',
    'Google DeepMind': 'deepmind',
    Anthropic: 'anthropic',
    Meta: 'meta',
    'Mistral AI': 'mistral',
    DeepSeek: 'deepseek',
    Alibaba: 'qwen',
    'Alibaba Cloud': 'alibaba',
    NVIDIA: 'nvidia',
    Microsoft: 'microsoft',
    'Microsoft Research': 'microsoft',
    'Stability AI': 'stability',
    Baidu: 'baidu',
    'Z.ai': 'zhipu',
    Apple: 'apple',
    'Technology Innovation Institute': 'tii',
    'Hugging Face': 'huggingface',
    Huawei: 'huawei',
    'LG AI Research': 'lg',
    Cursor: 'cursor',
    Kiro: 'kiro',
    xAI: 'xai',
};

const SKIP_WORDS = new Set(['of', 'the', 'and', 'for', 'on', 'ai']);

export function monogram(entity: string): string {
    const words = entity.replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(Boolean);
    const main = words.filter((w) => !SKIP_WORDS.has(w.toLowerCase()));
    const picked = (main.length ? main : words).slice(-2);
    if (words[0]?.toLowerCase() === 'government' && main.length > 1) return main.at(-1)!.slice(0, 2).toUpperCase();
    return picked.map((w) => w[0]).join('').toUpperCase().slice(0, 2);
}

/** Inline SVG logo for an entity, or null when it should fall back to a monogram. */
export function logoSvg(entity: string): string | null {
    const file = ENTITY_LOGO[entity];
    const svg = file ? LOGOS[file] : undefined;
    return svg ? svg.replace('<svg ', '<svg aria-hidden="true" focusable="false" class="cal-logo" ') : null;
}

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
    opts: { history?: boolean; idSuffix?: string } = {},
): string {
    const kind = opts.history ? 'history' : entityKind(entity);
    const pool = kind === 'history' ? BLOOM_POOL : kind === 'org' ? DOODLES_POOL : BLOCKS_POOL;
    const variant = kind === 'history' ? 'bloom' : kind === 'org' ? 'doodles' : 'blocks';
    const svg = renderSvgFromPool(pool, { name: entity, variant, size, colors: MASCOT_COLORS, motion: 'off', title: false });
    return opts.idSuffix ? namespaceSvgIds(svg, opts.idSuffix) : svg;
}

export function stickerSvg(name: string): string {
    return STICKERS[name] ?? '';
}

export async function qrSvg(url: string): Promise<string> {
    const svg = await QRCode.toString(url, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: INK, light: '#FFFFFF' } });
    return svg.replace('<svg ', '<svg role="img" aria-label="QR code linking to this month online" ');
}
