import { Database } from 'bun:sqlite';
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const migrations = [
    '0001_accounts_and_favorites',
    '0002_flatten_user_identity',
    '0003_enforce_flattened_user_identity',
    '0004_user_activity_columns',
    '0005_follows',
    '0006_notification_prefs',
    '0007_news_prefs',
    '0008_onboarding',
    '0009_tool_stacks',
    '0010_zaps',
    '0011_email_otp',
    '0012_tool_email_daily_counts',
    '0013_switch_votes',
    '0014_merge_cursor_into_grok_build',
    '0015_reconcile_stale_zap_ids',
    '0016_weekly_digest',
    '0017_prediction_votes',
];

function applyMigration(db: Database, name: string) {
    const path = new URL(`../../../migrations/${name}.sql`, import.meta.url);
    readFileSync(path, 'utf8')
        .split(';')
        .map(statement => statement.trim())
        .filter(Boolean)
        .forEach(statement => db.exec(`${statement};`));
}

test('applies prediction votes after all existing migrations and enforces one yes/no vote per voter', () => {
    const db = new Database(':memory:');
    try {
        for (const migration of migrations) applyMigration(db, migration);
        db.run(`
            INSERT INTO prediction_votes (prediction_id, voter_key, vote, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?)
        `, ['prediction-agentic-bills', 'g:1', 'yes', 100, 100]);
        db.run(`
            INSERT INTO prediction_votes (prediction_id, voter_key, vote, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(prediction_id, voter_key) DO UPDATE SET vote = excluded.vote, updated_at = excluded.updated_at
        `, ['prediction-agentic-bills', 'g:1', 'no', 200, 200]);

        expect(db.query('SELECT prediction_id, voter_key, vote, created_at, updated_at FROM prediction_votes').get()).toEqual({
            prediction_id: 'prediction-agentic-bills',
            voter_key: 'g:1',
            vote: 'no',
            created_at: 100,
            updated_at: 200,
        });
        expect(db.query('SELECT COUNT(*) AS count FROM prediction_votes').get()).toEqual({ count: 1 });
        expect(() => db.run(`
            INSERT INTO prediction_votes (prediction_id, voter_key, vote, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?)
        `, ['prediction-agentic-bills', 'g:2', 'maybe', 300, 300])).toThrow();
        expect(db.query("SELECT name FROM sqlite_schema WHERE type = 'index' AND name = 'prediction_votes_prediction_vote_idx'").get())
            .toEqual({ name: 'prediction_votes_prediction_vote_idx' });
    } finally {
        db.close();
    }
});
