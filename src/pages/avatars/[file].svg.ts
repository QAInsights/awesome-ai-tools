import type { APIRoute } from 'astro';
import { AVATARS, avatarSvg } from '../../lib/avatars/pool';

export function getStaticPaths() {
    return AVATARS.map((entry) => ({
        params: { file: entry.file },
    }));
}

export const GET: APIRoute = ({ params }) => {
    const entry = AVATARS.find((avatar) => avatar.file === params.file);
    if (!entry) {
        return new Response('Not found', {
            status: 404,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
    }

    return new Response(avatarSvg(entry, 64, { motion: 'off', idPrefix: `av-${entry.file}` }), {
        headers: { 'Content-Type': 'image/svg+xml; charset=utf-8' },
    });
};
