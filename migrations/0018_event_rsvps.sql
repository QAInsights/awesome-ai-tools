CREATE TABLE IF NOT EXISTS event_rsvps (
    event_year INTEGER NOT NULL,
    event_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (event_year, event_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_event_rsvps_lookup ON event_rsvps (event_year, event_id);
