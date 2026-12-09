import type { APIRoute } from 'astro';
import { getCookieSessionUser } from '../../../lib/server/route-auth';
import { isAllowedMutationRequest, jsonError } from '../../../lib/server/request-security';
import { getOrCreatePrefs, setEmailEnabled, setNewsEnabled, setWeeklyDigestEnabled, type NotificationPrefs } from '../../../lib/server/notification-prefs-repository';
import { requireDatabase } from '../../../lib/server/runtime-env';

export const prerender = false;

function responseBody(user: { email: string | null; emailVerified: boolean }, prefs: NotificationPrefs) {
    return {
        emailEnabled: prefs.emailEnabled,
        newsEnabled: prefs.newsEnabled,
        weeklyDigestEnabled: prefs.weeklyDigestEnabled,
        email: user.email,
        emailVerified: user.emailVerified,
    };
}

export const GET: APIRoute = async ({ cookies }) => {
    try {
        const db = requireDatabase();
        const user = await getCookieSessionUser(cookies, db);
        if (!user) return jsonError('Unauthorized', 401);
        const prefs = await getOrCreatePrefs(db, user.id);
        return Response.json(responseBody(user, prefs), {
            headers: { 'Cache-Control': 'private, no-store' },
        });
    } catch (error) {
        console.error('[Notifications] Preferences read failed:', error instanceof Error ? error.message : String(error));
        return jsonError('Notification preferences are temporarily unavailable', 503);
    }
};

export const PUT: APIRoute = async ({ request, cookies }) => {
    if (!isAllowedMutationRequest(request, import.meta.env.DEV)) return jsonError('Invalid request origin', 403);

    let body: Partial<Record<'emailEnabled' | 'newsEnabled' | 'weeklyDigestEnabled', unknown>> | null;
    try {
        body = await request.json() as typeof body;
    } catch {
        return jsonError('Invalid request body', 400);
    }
    const hasEmail = body !== null && Object.prototype.hasOwnProperty.call(body, 'emailEnabled');
    const hasNews = body !== null && Object.prototype.hasOwnProperty.call(body, 'newsEnabled');
    const hasWeekly = body !== null && Object.prototype.hasOwnProperty.call(body, 'weeklyDigestEnabled');
    if ((!hasEmail && !hasNews && !hasWeekly)
        || (hasEmail && typeof body?.emailEnabled !== 'boolean')
        || (hasNews && typeof body?.newsEnabled !== 'boolean')
        || (hasWeekly && typeof body?.weeklyDigestEnabled !== 'boolean')) {
        return jsonError('Invalid notification preference', 400);
    }

    try {
        const db = requireDatabase();
        const user = await getCookieSessionUser(cookies, db);
        if (!user) return jsonError('Unauthorized', 401);
        let prefs;
        if (hasEmail) prefs = await setEmailEnabled(db, user.id, body?.emailEnabled as boolean);
        if (hasNews) prefs = await setNewsEnabled(db, user.id, body?.newsEnabled as boolean);
        if (hasWeekly) prefs = await setWeeklyDigestEnabled(db, user.id, body?.weeklyDigestEnabled as boolean);
        return Response.json(responseBody(user, prefs!), {
            headers: { 'Cache-Control': 'private, no-store' },
        });
    } catch (error) {
        console.error('[Notifications] Preferences save failed:', error instanceof Error ? error.message : String(error));
        return jsonError('Unable to save notification preferences', 503);
    }
};
