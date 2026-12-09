import type { Database } from './db';
import { renderWeeklyDigest, type WeeklyDigestTool } from './email-templates/weekly-digest';
import type { EmailSendResult, OutboundEmail } from './email';

const WEEK_MS = 7 * 86_400_000;
const MAX_LOOKBACK_MS = 8 * 86_400_000;
const TRACKED_TOOLS = 'SELECT user_id, tool_slug FROM follows UNION SELECT user_id, tool_slug FROM favorites';
// Allow one extra day for a delayed weekly run without resurfacing stale activity.
const WINDOW_START = `MAX(COALESCE((
    SELECT MAX(d.window_end_at) FROM weekly_digest_deliveries d
    WHERE d.user_id = t.user_id AND d.status IN ('sent', 'holdout')
), ?), ?)`;

export interface WeeklyDigestCatalog {
    addedAt: ReadonlyMap<string, string>;
    toolName(slug: string): string | undefined;
    alternatives(slug: string): ReadonlyArray<{ slug: string; name: string }>;
}

interface DigestWindow {
    id: string;
    since: number;
    slugs: string;
}

interface Candidate extends DigestWindow {
    display_name: string;
    email: string;
    unsubscribe_token: string;
}

interface WeeklyVote {
    user_id: string;
    source_tool: string;
    target_tool: string;
    votes: number;
}

interface WeeklyDigestOptions {
    db: Database;
    catalog: WeeklyDigestCatalog;
    sendEmail(message: OutboundEmail): Promise<EmailSendResult>;
    siteOrigin: string;
    now?: number;
    dryRun?: boolean;
}

export function isWeeklyDigestHoldout(userId: string): boolean {
    // A fixed FNV-1a bucket keeps the same tenth of accounts in the holdout each week.
    let hash = 0x811c9dc5;
    for (let index = 0; index < userId.length; index++) {
        hash = Math.imul(hash ^ userId.charCodeAt(index), 0x01000193);
    }
    return (hash >>> 0) % 10 === 0;
}

async function getVoteCounts(db: Database, now: number, windows: DigestWindow[]) {
    const { results } = await db.prepare(`
        WITH windows AS (
            SELECT value ->> '$.id' AS user_id, value ->> '$.since' AS since, value ->> '$.slugs' AS slugs
            FROM json_each(?)
        )
        SELECT w.user_id, v.source_tool, v.target_tool, COUNT(*) AS votes
        FROM windows w
        JOIN json_each(w.slugs) s
        JOIN switch_votes v ON v.source_tool = s.value
        WHERE (v.created_at > w.since AND v.created_at <= ?) OR (v.updated_at > w.since AND v.updated_at <= ?)
        GROUP BY w.user_id, v.source_tool, v.target_tool
        ORDER BY w.user_id, v.source_tool, votes DESC, v.target_tool
    `).bind(JSON.stringify(windows.map(({ id, since, slugs }) => ({ id, since, slugs }))), now, now).all<WeeklyVote>();
    const counts = new Map<string, WeeklyVote[]>();
    for (const row of results ?? []) {
        const key = JSON.stringify([row.user_id, row.source_tool]);
        const votes = counts.get(key) ?? [];
        votes.push(row);
        counts.set(key, votes);
    }
    return counts;
}

function makeToolResolver(catalog: WeeklyDigestCatalog, counts: Map<string, WeeklyVote[]>, now: number) {
    const cache = new Map<string, WeeklyDigestTool['alternatives']>();
    return (window: DigestWindow) => (JSON.parse(window.slugs) as string[]).sort().flatMap(slug => {
        const name = catalog.toolName(slug);
        if (!name) return [];
        const ranked = cache.get(slug) ?? catalog.alternatives(slug);
        cache.set(slug, ranked);
        const alternatives = ranked.filter(alternative => {
            const added = Date.parse(catalog.addedAt.get(alternative.slug) ?? '');
            return added > window.since && added <= now;
        });
        const votes = (counts.get(JSON.stringify([window.id, slug])) ?? []).map(vote => ({
            name: catalog.toolName(vote.target_tool) ?? vote.target_tool,
            count: vote.votes,
        }));
        return alternatives.length || votes.length ? [{ slug, name, alternatives, votes }] : [];
    });
}

export async function getWeeklyDigestPreview(db: Database, catalog: WeeklyDigestCatalog, userId: string, now = Date.now()) {
    const { results } = await db.prepare(`
        SELECT t.user_id AS id, ${WINDOW_START} AS since, json_group_array(t.tool_slug) AS slugs
        FROM (${TRACKED_TOOLS}) t WHERE t.user_id = ? GROUP BY t.user_id
    `).bind(now - WEEK_MS, now - MAX_LOOKBACK_MS, userId).all<DigestWindow>();
    if (!results?.length) return [];
    return makeToolResolver(catalog, await getVoteCounts(db, now, results), now)(results[0]!);
}

export async function runWeeklyDigest({ db, catalog, sendEmail, siteOrigin, now: asOf, dryRun = false }: WeeklyDigestOptions) {
    const now = asOf ?? Date.now();
    const summary = { candidates: 0, sent: 0, wouldSend: 0, holdout: 0, skippedNoChanges: 0, failed: 0, dryRun };
    const { results } = await db.prepare(`
        SELECT u.id, u.display_name, u.email, p.unsubscribe_token, ${WINDOW_START} AS since,
            json_group_array(t.tool_slug) AS slugs
        FROM notification_prefs p
        JOIN users u ON u.id = p.user_id
        JOIN (${TRACKED_TOOLS}) t ON t.user_id = u.id
        WHERE p.weekly_digest_enabled = 1 AND u.email_verified = 1 AND u.email <> ''
          AND NOT EXISTS (
              SELECT 1 FROM weekly_digest_deliveries d WHERE d.user_id = u.id AND (d.claimed_at > ? OR d.sent_at > ?)
          )
        GROUP BY u.id
        ORDER BY u.created_at, u.id
    `).bind(now - WEEK_MS, now - MAX_LOOKBACK_MS, now - WEEK_MS, now - WEEK_MS).all<Candidate>();
    summary.candidates = results?.length ?? 0;
    if (!results?.length) return summary;

    const resolve = makeToolResolver(catalog, await getVoteCounts(db, now, results), now);
    let attempted = 0;
    let lastSendAt = 0;
    for (const candidate of results) {
        if (!dryRun && attempted >= 60) break;
        const tools = resolve(candidate);
        if (!tools.length) {
            summary.skippedNoChanges++;
            continue;
        }
        const holdout = isWeeklyDigestHoldout(candidate.id);
        if (dryRun) {
            if (holdout) summary.holdout++;
            else summary.wouldSend++;
            continue;
        }
        attempted++;
        try {
            if (!holdout && lastSendAt) {
                const delay = 600 - (Date.now() - lastSendAt);
                if (delay > 0) await new Promise(resolve => setTimeout(resolve, delay));
            }
            const claimTime = asOf ?? Date.now();
            // Claim before contacting Resend; keep ambiguous failures claimed to avoid duplicate mail.
            const result = await db.prepare(`
                INSERT OR IGNORE INTO weekly_digest_deliveries (user_id, claimed_at, status, window_end_at)
                SELECT u.id, ?, ?, ?
                FROM users u JOIN notification_prefs p ON p.user_id = u.id
                WHERE u.id = ? AND p.weekly_digest_enabled = 1 AND u.email_verified = 1 AND u.email = ?
                  AND NOT EXISTS (
                      SELECT 1 FROM weekly_digest_deliveries d WHERE d.user_id = u.id AND (d.claimed_at > ? OR d.sent_at > ?)
                  )
            `).bind(claimTime, holdout ? 'holdout' : 'claimed', now, candidate.id, candidate.email, claimTime - WEEK_MS, claimTime - WEEK_MS).run();
            if (!result.meta.changes) continue;
            if (holdout) {
                summary.holdout++;
                continue;
            }
            const unsubscribeUrl = `${siteOrigin}/unsubscribe?token=${encodeURIComponent(candidate.unsubscribe_token)}&kind=weekly_digest`;
            const rendered = renderWeeklyDigest({ userName: candidate.display_name, tools, unsubscribeUrl, siteOrigin });
            lastSendAt = Date.now();
            const sent = await sendEmail({ to: candidate.email, ...rendered, unsubscribeUrl });
            if (sent.dryRun) {
                summary.dryRun = true;
                summary.wouldSend++;
                await db.prepare('DELETE FROM weekly_digest_deliveries WHERE user_id = ? AND claimed_at = ?')
                    .bind(candidate.id, claimTime).run();
            } else {
                await db.prepare(`
                    UPDATE weekly_digest_deliveries SET status = 'sent', sent_at = ?, message_id = ?
                    WHERE user_id = ? AND claimed_at = ?
                `).bind(asOf ?? Date.now(), sent.messageId, candidate.id, claimTime).run();
                summary.sent++;
            }
        } catch {
            summary.failed++;
        }
    }
    return summary;
}
