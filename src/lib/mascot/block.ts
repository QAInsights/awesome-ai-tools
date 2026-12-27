export const BLOCK_SVG = `<svg id="robo-block" viewBox="0 0 200 200" width="200" height="200" xmlns="http://www.w3.org/2000/svg" data-robo="block" data-robo-motion="off" role="img">
        <title>Block robot</title>
        <style>@media (prefers-reduced-motion:no-preference){#robo-block :is(.rb-body,.rb-bob){animation:robo-block-bob 2.4s infinite ease-in-out}@keyframes robo-block-bob{50%{translate:0 -6px}}#robo-block .rb-look{animation:robo-block-look 2.4s infinite ease-in-out}@keyframes robo-block-look{0%,18%,84%,100%{translate:0 0}28%,44%{translate:-7.6px 0}56%,72%{translate:7.6px 0}}#robo-block .rb-eyes{transform-box:fill-box;transform-origin:center;animation:robo-block-blink 2.4s infinite}@keyframes robo-block-blink{0%,44%,52%,100%{transform:scaleY(1)}48%{transform:scaleY(.1)}}}</style>
        <defs>
            <linearGradient id="robo-block-body" x1="0" y1="0" x2="0.3" y2="1"><stop offset="0" stop-color="#f5ce6a"/><stop offset="0.55" stop-color="#f2c040"/><stop offset="1" stop-color="#c29a33"/></linearGradient>
            <linearGradient id="robo-block-visor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#262A33"/><stop offset="0.5" stop-color="#0B0D12"/><stop offset="1" stop-color="#030405"/></linearGradient>
            <radialGradient id="robo-block-eye" cx="0.45" cy="0.42" r="0.7"><stop offset="0" stop-color="#FFFFFF"/><stop offset="0.45" stop-color="#E4FAFF"/><stop offset="0.8" stop-color="#8EE0FF"/><stop offset="1" stop-color="#3CB8F5"/></radialGradient>
            <pattern id="robo-block-dots" width="3.2" height="3.2" patternUnits="userSpaceOnUse"><circle cx="1.6" cy="1.6" r="0.75" fill="#0A3A5C" opacity="0.28"/></pattern>
            <filter id="robo-block-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5"/></filter>
            <filter id="robo-block-soft" x="-50%" y="-200%" width="200%" height="500%"><feGaussianBlur in="SourceGraphic" stdDeviation="1.6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
            <filter id="robo-block-shadow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="4"/></filter>
            <linearGradient id="robo-block-alt" x1="0" y1="0" x2="0.3" y2="1"><stop offset="0" stop-color="#b89c53"/><stop offset="1" stop-color="#8b6e25"/></linearGradient>
            <clipPath id="robo-block-clip"><polygon points="38,48 62,48 62,34 138,34 138,48 162,48 166,52 166,138 140,168 60,168 34,138 34,52"/></clipPath>
            <clipPath id="robo-block-eyeclip"><circle cx="80" cy="113" r="10.540000000000001"/><circle cx="120" cy="113" r="10.540000000000001"/></clipPath>
        </defs>
        <g class="rb-body">
            <g transform="translate(0 6)" fill="#000" stroke="#000" stroke-width="10" stroke-linejoin="round" opacity="0.35" filter="url(#robo-block-shadow)"><polygon points="38,48 62,48 62,34 138,34 138,48 162,48 166,52 166,138 140,168 60,168 34,138 34,52"/></g>

            <g fill="url(#robo-block-body)" stroke="url(#robo-block-body)" stroke-width="10" stroke-linejoin="round" stroke-linecap="round"><polygon points="38,48 62,48 62,34 138,34 138,48 162,48 166,52 166,138 140,168 60,168 34,138 34,52"/></g>
            <g fill="none" stroke="#a5832c" stroke-width="2.4" opacity="0.55" transform="translate(100 104) scale(0.88) translate(-100 -104)"><polygon points="38,48 62,48 62,34 138,34 138,48 162,48 166,52 166,138 140,168 60,168 34,138 34,52"/></g>
            <g fill="none" stroke="#f8dc96" stroke-width="1.6" opacity="0.6" transform="translate(100 105.6) scale(0.88) translate(-100 -104)"><polygon points="38,48 62,48 62,34 138,34 138,48 162,48 166,52 166,138 140,168 60,168 34,138 34,52"/></g>
            <g clip-path="url(#robo-block-clip)"><ellipse cx="70" cy="34" rx="90" ry="40" fill="#FFFFFF" opacity="0.14"/></g>

            <g class="rb-light"><circle cx="91" cy="159" r="2.6" fill="#856a23"/><circle cx="100" cy="159" r="2.6" fill="#856a23"/><circle cx="109" cy="159" r="2.6" fill="#856a23"/><circle cx="48" cy="58" r="3.6" fill="#6d561d"/><circle cx="47.2" cy="57.2" r="1.2" fill="#f6d379" opacity="0.7"/><circle cx="152" cy="58" r="3.6" fill="#6d561d"/><circle cx="151.2" cy="57.2" r="1.2" fill="#f6d379" opacity="0.7"/><rect x="72" y="60" width="56" height="9" rx="4.5" fill="#FFFFFF" filter="url(#robo-block-soft)"/></g>
            <rect x="40" y="76" width="120" height="74" rx="28" fill="#a9862d"/>
            <rect x="40" y="76" width="120" height="74" rx="28" fill="none" stroke="#f7d683" stroke-width="1.4" opacity="0.7"/>
            <rect x="46" y="82" width="108" height="62" rx="22" fill="url(#robo-block-visor)"/>
            <rect x="59.2" y="86" width="48.6" height="6.2" rx="3" fill="#FFFFFF" opacity="0.1"/>
        </g>

            <g class="rb-bob"><g class="rb-look"><g class="rb-eyes">
                <g filter="url(#robo-block-glow)" opacity="0.9"><g fill="#32BFFF"><circle cx="80" cy="113" r="10.540000000000001"/><circle cx="120" cy="113" r="10.540000000000001"/></g><g stroke="#32BFFF"></g></g>
                <g fill="url(#robo-block-eye)"><circle cx="80" cy="113" r="10.540000000000001"/><circle cx="120" cy="113" r="10.540000000000001"/></g><g stroke="#D4F7FF"></g>
                <g clip-path="url(#robo-block-eyeclip)"><rect x="46" y="82" width="108" height="62" fill="url(#robo-block-dots)"/></g>
            </g>
    </g></g></svg>
`;

export function blockMascotSvg(instance: string): string {
    return BLOCK_SVG
        .replaceAll('robo-block', `robo-block-${instance}`)
        .replace(/<title>[\s\S]*?<\/title>/g, '')
        .replaceAll('role="img"', 'aria-hidden="true" focusable="false"')
        .replace(/<svg\b[^>]*>/, root => root
            .replace(/\s+(?:width|height)="[^"]*"/g, '')
            .replace(/<svg\b/, '<svg class="mascot-svg"'));
}
