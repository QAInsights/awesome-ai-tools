ALTER TABLE notification_prefs ADD COLUMN weekly_digest_enabled INTEGER NOT NULL DEFAULT 0 CHECK (weekly_digest_enabled IN (0, 1));

CREATE TABLE weekly_digest_deliveries (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    claimed_at INTEGER NOT NULL,
    window_end_at INTEGER NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('claimed', 'sent', 'holdout')),
    sent_at INTEGER,
    message_id TEXT,
    PRIMARY KEY (user_id, claimed_at)
);

CREATE INDEX switch_votes_updated_at_idx ON switch_votes(updated_at);
CREATE INDEX switch_votes_created_at_idx ON switch_votes(created_at);
