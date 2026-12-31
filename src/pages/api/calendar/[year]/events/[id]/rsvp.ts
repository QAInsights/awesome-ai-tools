import type { APIRoute } from 'astro';
import { EVENTS, YEAR } from '../../../../../../lib/calendar/data';
import { hasEventRsvp } from '../../../../../../lib/calendar/event-pages';
import { enforceRateLimit } from '../../../../../../lib/server/rate-limit';
import { isAllowedMutationRequest, jsonError } from '../../../../../../lib/server/request-security';
import { getCookieSessionUser } from '../../../../../../lib/server/route-auth';
import { getEventRsvpWriteLimiter, requireDatabase } from '../../../../../../lib/server/runtime-env';

export const prerender = false;

const headers = { 'Cache-Control': 'private, no-store' };

interface RsvpRow {
    count: number;
    going: number;
}

function handleRsvp(method: 'GET' | 'PUT' | 'DELETE'): APIRoute {
    return async ({ request, cookies, params }) => {
        if (method !== 'GET' && !isAllowedMutationRequest(request, import.meta.env.DEV)) {
            return jsonError('Invalid request origin', 403, { headers });
        }

        const event = params.year === String(YEAR) ? EVENTS.find((entry) => entry.id === params.id) : undefined;
        if (!event || !hasEventRsvp(event, YEAR)) return jsonError('Event RSVP not found', 404, { headers });

        try {
            const db = requireDatabase();
            const user = await getCookieSessionUser(cookies, db, false);
            const read = db.prepare(`
                SELECT COUNT(*) AS count, COALESCE(MAX(user_id = ?), 0) AS going
                FROM event_rsvps WHERE event_year = ? AND event_id = ?
            `).bind(user?.id ?? null, YEAR, event.id);

            let row: RsvpRow | null;
            if (method === 'GET') {
                row = await read.first<RsvpRow>();
            } else {
                if (!user) return jsonError('Unauthorized', 401, { headers });
                const limited = await enforceRateLimit(getEventRsvpWriteLimiter(), user.id);
                if (limited) return limited;
                const mutation = db.prepare(method === 'PUT'
                    ? 'INSERT OR IGNORE INTO event_rsvps (event_year, event_id, user_id) VALUES (?, ?, ?)'
                    : 'DELETE FROM event_rsvps WHERE event_year = ? AND event_id = ? AND user_id = ?'
                ).bind(YEAR, event.id, user.id);
                const [, result] = await db.batch<RsvpRow>([mutation, read]);
                row = result?.results[0] ?? null;
            }

            if (!row) throw new Error('RSVP aggregate missing');
            return Response.json({ count: row.count, going: row.going === 1 }, { headers });
        } catch {
            return jsonError('Event RSVP temporarily unavailable', 503, { headers });
        }
    };
}

export const GET = handleRsvp('GET');
export const PUT = handleRsvp('PUT');
export const DELETE = handleRsvp('DELETE');
