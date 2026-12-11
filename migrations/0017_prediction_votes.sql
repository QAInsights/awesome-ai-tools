CREATE TABLE prediction_votes (
    prediction_id TEXT NOT NULL,
    voter_key TEXT NOT NULL,
    vote TEXT NOT NULL CHECK (vote IN ('yes', 'no')),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (prediction_id, voter_key)
);

CREATE INDEX prediction_votes_prediction_vote_idx ON prediction_votes(prediction_id, vote);
