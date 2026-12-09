import { Database as SQLite } from 'bun:sqlite';
import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import type { Database } from './db';
import { getWeeklyDigestPreview, isWeeklyDigestHoldout, runWeeklyDigest } from './weekly-digest';
import type { OutboundEmail } from './email';
import { unsubscribeByToken } from './notification-prefs-repository';

const now = Date.parse('2026-12-09T06:00:00Z');
const day = 86_400_000;
const siteOrigin = 'https://ai.dosa.dev';
const catalog = {
    addedAt: new Map([['recent', '2026-12-08'], ['old', '2026-12-01'], ['future', '2026-12-10']]),
    toolName: (slug: string) => ({ source: 'Source <tool>', empty: 'Empty', recent: 'Recent & new', saved: 'Saved' }[slug]),
    alternatives: (slug: string) => slug === 'source'
        ? [{ slug: 'recent', name: 'Recent & new' }, { slug: 'old', name: 'Old' }, { slug: 'future', name: 'Future' }]
        : [],
};
const member = 'github:local-staging-tester';
const holdout = Array.from({ length: 30 }, (_, index) => `github:${index}`).find(isWeeklyDigestHoldout)!;
let sql: SQLite;
let db: Database;

beforeEach(() => {
    sql = new SQLite(':memory:');
    const migrations = new URL('../../../migrations/', import.meta.url);
    for (const migration of readdirSync(migrations).filter(path => path.endsWith('.sql')).sort()) {
        sql.exec(readFileSync(new URL(migration, migrations), 'utf8'));
    }
    db = {
        prepare(statement: string) {
            return {
                bind(...values: (string | number)[]) {
                    return {
                        all: async () => ({ results: sql.query(statement).all(...values) }),
                        run: async () => ({ meta: sql.query(statement).run(...values) }),
                    };
                },
            };
        },
    } as unknown as Database;
});

afterEach(() => sql.close());

function addUser(id: string, verified: boolean, optedIn: boolean, source = 'source') {
    sql.run(`
        INSERT INTO users (id, provider, provider_user_id, display_name, email, email_verified, created_at, updated_at)
        VALUES (?, 'github', ?, 'Ada <test>', ?, ?, 1, 1)
    `, [id, id.slice(7), `${id.slice(7)}@example.test`, Number(verified)]);
    sql.run('INSERT INTO notification_prefs (user_id, unsubscribe_token, news_enabled, updated_at) VALUES (?, ?, 1, 1)',
        [id, `token-${id}`]);
    if (optedIn) sql.run('UPDATE notification_prefs SET weekly_digest_enabled = 1 WHERE user_id = ?', [id]);
    sql.run('INSERT INTO follows (user_id, tool_slug, created_at) VALUES (?, ?, 1)', [id, source]);
}

function vote(source: string, voter: string, target: string, created: number, updated = created) {
    sql.run('INSERT INTO switch_votes VALUES (?, ?, ?, ?, ?)', [source, voter, target, created, updated]);
}

describe('weekly digest', () => {
    test('uses verified opt-ins, only recent alternatives and votes, and deduplicates follows and saves', async () => {
        addUser(member, true, true);
        addUser('github:off', true, false);
        addUser('github:unverified', false, true);
        addUser('github:empty', true, true, 'empty');
        addUser(holdout, true, true);
        sql.run('INSERT INTO favorites VALUES (?, ?, 1), (?, ?, 1)', [member, 'source', member, 'saved']);
        vote('source', 'a', 'recent', now - day);
        vote('source', 'b', 'recent', now - 8 * day, now - day);
        vote('source', 'c', 'recent', now - 7 * day);
        vote('source', 'd', 'future', now + 1);
        vote('saved', 'e', 'recent', now);
        vote('untracked', 'f', 'recent', now);
        expect(await getWeeklyDigestPreview(db, catalog, member, now)).toMatchObject([
            { slug: 'saved', alternatives: [], votes: [{ count: 1 }] },
            { slug: 'source', alternatives: [{ slug: 'recent' }], votes: [{ count: 2 }] },
        ]);
        const sendEmail = mock(async (_message: OutboundEmail) => ({ messageId: 'resend-id', dryRun: false }));

        expect(await runWeeklyDigest({ db, catalog, now, siteOrigin, sendEmail }))
            .toEqual({ candidates: 3, sent: 1, wouldSend: 0, holdout: 1, skippedNoChanges: 1, failed: 0, dryRun: false });
        expect(sendEmail).toHaveBeenCalledTimes(1);
        const [{ html, text, to, unsubscribeUrl }] = sendEmail.mock.calls[0]!;
        expect(to).toBe('local-staging-tester@example.test');
        expect(text.match(/Source <tool>:/g)).toHaveLength(1);
        expect(text).toContain('Recent & new: 2 votes');
        expect(text).toContain('Recent & new: 1 vote');
        expect(text).not.toContain('Future');
        expect(text).not.toContain('Old');
        expect(html).toContain('Source &lt;tool&gt;');
        expect(html).toContain('ref=newsletter&amp;utm_source=email&amp;utm_medium=email&amp;utm_campaign=weekly_digest');
        expect(text).toContain('/settings?ref=newsletter&utm_source=email&utm_medium=email&utm_campaign=weekly_digest');
        expect(unsubscribeUrl).toEndWith('&kind=weekly_digest');
        expect(sql.query('SELECT user_id, status, sent_at FROM weekly_digest_deliveries ORDER BY status').all()).toEqual([
            { user_id: holdout, status: 'holdout', sent_at: null },
            { user_id: member, status: 'sent', sent_at: now },
        ]);
    });

    test('dry-run writes nothing, concurrent runs claim once, and a user can send again after seven days', async () => {
        addUser(member, true, true);
        const sendEmail = mock(async (_message: OutboundEmail) => ({ messageId: 'resend-id', dryRun: false }));
        const options = { db, catalog, now, siteOrigin, sendEmail };
        expect(await runWeeklyDigest({ ...options, dryRun: true })).toMatchObject({ wouldSend: 1, sent: 0 });
        expect(sql.query('SELECT COUNT(*) AS count FROM weekly_digest_deliveries').get()).toEqual({ count: 0 });
        expect(sendEmail).not.toHaveBeenCalled();
        await Promise.all([runWeeklyDigest(options), runWeeklyDigest(options)]);
        expect(sendEmail).toHaveBeenCalledTimes(1);
        const next = now + 7 * day;
        vote('source', 'voter', 'recent', next - day);
        expect(await runWeeklyDigest({ ...options, now: next - 1 })).toMatchObject({ sent: 0, candidates: 0 });
        expect(await runWeeklyDigest({ ...options, now: next })).toMatchObject({ sent: 1 });
        expect(sendEmail).toHaveBeenCalledTimes(2);
    });

    test('does not retry a potentially delivered message and isolates unsubscribe', async () => {
        addUser(member, true, true);
        const sendEmail = mock(async (_message: OutboundEmail) => { throw new Error('timeout'); });
        const options = { db, catalog, now, siteOrigin, sendEmail };
        expect(await runWeeklyDigest(options)).toMatchObject({ failed: 1, sent: 0 });
        expect(await runWeeklyDigest(options)).toMatchObject({ candidates: 0, sent: 0 });
        expect(sendEmail).toHaveBeenCalledTimes(1);
        expect(await unsubscribeByToken(db, `token-${member}`, 'weekly_digest')).toBe(true);
        expect(sql.query('SELECT email_enabled, news_enabled, weekly_digest_enabled FROM notification_prefs').get())
            .toEqual({ email_enabled: 1, news_enabled: 1, weekly_digest_enabled: 0 });
    });

    test('keeps the first day of activity when the next delivery slips to day eight', async () => {
        addUser(member, true, true);
        addUser(holdout, true, true);
        const sendEmail = mock(async (_message: OutboundEmail) => ({ messageId: 'resend-id', dryRun: false }));
        const options = { db, catalog, now: now + 1_000, siteOrigin, sendEmail };
        expect(await runWeeklyDigest(options)).toMatchObject({ sent: 1, holdout: 1 });
        expect(await runWeeklyDigest({ ...options, now: now + 7 * day })).toMatchObject({ candidates: 0 });

        vote('source', 'first-day-voter', 'recent', now + 2_000);
        const previewTime = now + 8 * day;
        expect(await getWeeklyDigestPreview(db, catalog, member, previewTime)).toMatchObject([
            { slug: 'source', alternatives: [{ slug: 'future' }], votes: [{ count: 1 }] },
        ]);
        expect(await runWeeklyDigest({ ...options, now: previewTime })).toMatchObject({ sent: 1, holdout: 1 });
        const message = sendEmail.mock.calls[1]![0].text;
        expect(message).toContain('Recent & new: 1 vote');
        expect(message).toContain('Future: https://ai.dosa.dev/tools/future');
        expect(message).not.toContain('Recent & new: https://ai.dosa.dev/tools/recent');
    });

    test('caps the window at eight days after a long gap', async () => {
        addUser(member, true, true);
        const sendEmail = mock(async (_message: OutboundEmail) => ({ messageId: 'resend-id', dryRun: false }));
        const options = { db, catalog, now, siteOrigin, sendEmail };
        expect(await runWeeklyDigest(options)).toMatchObject({ sent: 1 });
        const next = now + 21 * day;
        vote('source', 'stale-voter', 'recent', next - 9 * day);
        vote('source', 'recent-voter', 'recent', next - 7.5 * day);
        expect(await getWeeklyDigestPreview(db, catalog, member, next)).toMatchObject([
            { slug: 'source', alternatives: [], votes: [{ count: 1 }] },
        ]);
        expect(await runWeeklyDigest({ ...options, now: next })).toMatchObject({ sent: 1 });
        expect(sendEmail.mock.calls[1]![0].text).toContain('Recent & new: 1 vote');
        expect(sendEmail.mock.calls[1]![0].text).not.toContain('New alternatives:');
    });
});
