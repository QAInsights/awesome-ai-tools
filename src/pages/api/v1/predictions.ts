import type { APIRoute } from 'astro';
import { EVENTS } from '../../../lib/calendar/data';
import { enforceRateLimit } from '../../../lib/server/rate-limit';
import { isAllowedMutationRequest, jsonError } from '../../../lib/server/request-security';
import { getPredictionWriteLimiter, getTurnstileSecret, requireDatabase } from '../../../lib/server/runtime-env';
import { getSwitchVoter, hashSwitchIdentity } from '../../../lib/server/switch-voter';
import { getPredictionVotes, setPredictionVote, type PredictionVote } from '../../../lib/server/predictions-repository';
import { verifyTurnstile } from '../../../lib/server/turnstile';
import { getCookieSessionUser } from '../../../lib/server/route-auth';

export const prerender = false;
const HEADERS = { 'Cache-Control': 'private, no-store' };
const predictionIds = new Set(EVENTS.filter(event => event.confidence === 'prediction').map(event => event.id));

export const GET: APIRoute = async ({ cookies }) => {
    try {
        const db = requireDatabase();
        return Response.json(await getPredictionVotes(db, await getSwitchVoter(cookies, db)), { headers: HEADERS });
    } catch {
        return jsonError('Prediction voting is temporarily unavailable', 503);
    }
};

export const POST: APIRoute = async ({ request, cookies }) => {
    if (!isAllowedMutationRequest(request, import.meta.env.DEV)) return jsonError('Invalid request origin', 403);
    let body: { prediction?: unknown; vote?: unknown; token?: unknown } | null;
    try {
        body = await request.json();
    } catch {
        return jsonError('Invalid request body', 400);
    }
    if (typeof body?.prediction !== 'string' || !predictionIds.has(body.prediction)) {
        return jsonError('Invalid prediction', 400);
    }
    if (body.vote !== 'yes' && body.vote !== 'no' && body.vote !== null) {
        return jsonError('Invalid vote', 400);
    }
    if (typeof body.token !== 'string' || !body.token) return jsonError('turnstile_failed', 403);
    try {
        const ip = request.headers.get('CF-Connecting-IP')?.trim() || 'unknown';
        const limited = await enforceRateLimit(getPredictionWriteLimiter(), await hashSwitchIdentity(ip));
        if (limited) return limited;
        const secret = getTurnstileSecret();
        if (!secret) return jsonError('Prediction voting is temporarily unavailable', 503);
        const db = requireDatabase();
        const [verified, user] = await Promise.all([
            verifyTurnstile(body.token, secret, request.headers.get('CF-Connecting-IP')),
            getCookieSessionUser(cookies, db, false),
        ]);
        if (!verified) return jsonError('turnstile_failed', 403);
        const voterKey = (await getSwitchVoter(cookies, db, true, user))!;
        return Response.json(await setPredictionVote(db, body.prediction, voterKey, body.vote as PredictionVote), { headers: HEADERS });
    } catch {
        return jsonError('Prediction voting is temporarily unavailable', 503);
    }
};
