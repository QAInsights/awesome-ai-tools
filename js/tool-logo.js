import { toolIconSrc } from '../src/lib/tool-icon.ts';

const MIN_LOGO_PX = 48;

function edgePixels(img) {
    const canvas = document.createElement('canvas');
    const width = canvas.width = img.naturalWidth;
    const height = canvas.height = img.naturalHeight;
    const context = canvas.getContext('2d');
    context.drawImage(img, 0, 0);
    return [[width >> 1, 1], [width >> 1, height - 2], [1, height >> 1], [width - 2, height >> 1]]
        .map(([x, y]) => context.getImageData(x, y, 1, 1).data);
}

/** Full-bleed logos fill the tile; transparent ones sit padded on white; tiny or missing ones show the category icon. */
function applyLogo(img) {
    const tile = img.closest('[data-tool-logo]');
    if (!tile) return;
    delete tile.dataset.logo;
    tile.style.backgroundColor = '';
    if (img.naturalWidth < MIN_LOGO_PX) {
        tile.dataset.logo = 'missing';
        return;
    }
    try {
        const edges = edgePixels(img);
        if (edges.some(([, , , alpha]) => alpha < 200)) tile.dataset.logo = 'padded';
        else tile.style.backgroundColor = `rgb(${edges[0].slice(0, 3).join(',')})`;
    } catch {
        tile.dataset.logo = 'padded';
    }
}

export function watchLogos(root = document) {
    root.querySelectorAll('[data-tool-logo] img').forEach(img => {
        if (img.dataset.watched) return;
        img.dataset.watched = 'true';
        img.addEventListener('load', () => applyLogo(img));
        img.addEventListener('error', () => applyLogo(img));
        if (img.complete && img.getAttribute('src')) applyLogo(img);
    });
}

export function createToolLogo({ slug, categorySlug }) {
    const tile = document.createElement('span');
    tile.className = 'tool-logo';
    tile.dataset.toolLogo = '';
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('aria-hidden', 'true');
    icon.append(document.createElementNS('http://www.w3.org/2000/svg', 'use'));
    icon.firstChild.setAttribute('href', `/images/nav-icons.svg#cat-${categorySlug}`);
    const img = document.createElement('img');
    img.alt = '';
    img.decoding = 'async';
    img.src = toolIconSrc(slug);
    tile.append(icon, img);
    return tile;
}
