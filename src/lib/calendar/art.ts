import { BLOCKS_AVATARS, renderSvgFromPool } from '@winkfold/avatars/core';
import QRCode from 'qrcode';
import { INK } from './tokens';

const logoFiles = import.meta.glob('../../assets/calendar/logos/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const stickerFiles = import.meta.glob('../../assets/calendar/stickers/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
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
const POOL = BLOCKS_AVATARS.filter((a) => FRIENDLY.has(a.id.split('/')[1] ?? ''));

// One fixed palette, so an entity keeps the same mascot in every month.
const MASCOT_COLORS = ['#FF7A59', '#FFC83D', '#7FD8BE', '#8EC5FF', '#C9A7FF'];

export function mascotSvg(entity: string, size: number): string {
    return renderSvgFromPool(POOL, { name: entity, variant: 'blocks', size, colors: MASCOT_COLORS, motion: 'off', title: false });
}

export function stickerSvg(name: string): string {
    return STICKERS[name] ?? '';
}

export async function qrSvg(url: string): Promise<string> {
    const svg = await QRCode.toString(url, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: INK, light: '#FFFFFF' } });
    return svg.replace('<svg ', '<svg role="img" aria-label="QR code linking to this month online" ');
}
