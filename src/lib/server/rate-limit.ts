import type { RateLimit } from '@cloudflare/workers-types';
import { jsonError } from './request-security';

export const RATE_LIMIT_RETRY_AFTER_SECONDS = 60;

export async function enforceRateLimit(limiter: RateLimit | undefined, key: string): Promise<Response | null> {
    if (!limiter) return null;

    try {
        const outcome = await limiter.limit({ key });
        if (outcome.success) return null;
        return jsonError('rate_limited', 429, {
            code: 'rate_limited',
            hint: `Too many requests. Wait ${RATE_LIMIT_RETRY_AFTER_SECONDS} seconds before retrying.`,
            headers: {
                'Cache-Control': 'private, no-store',
                'Retry-After': String(RATE_LIMIT_RETRY_AFTER_SECONDS),
            },
        });
    } catch {
        console.warn('[Rate limit] Limiter unavailable; allowing request.');
        return null;
    }
}
