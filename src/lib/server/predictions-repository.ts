import { EVENTS } from '../calendar/data';
import type { Database } from './db';

export type PredictionVote = 'yes' | 'no';
export type PredictionVotes = {
    counts: Record<string, { yes: number; no: number }>;
    mine: Record<string, PredictionVote>;
};

type PredictionVoteRow = { prediction_id: string; vote: PredictionVote; votes?: number };

const predictionIds = EVENTS.filter(event => event.confidence === 'prediction').map(event => event.id);
const COUNTS_TTL_MS = 60_000;
const countsCache = new WeakMap<Database, { expiresAt: number; counts: PredictionVotes['counts'] }>();
const countsVersions = new WeakMap<Database, number>();

function invalidateCounts(db: Database) {
    countsCache.delete(db);
    countsVersions.set(db, (countsVersions.get(db) ?? 0) + 1);
}

function emptyCounts(): PredictionVotes['counts'] {
    return Object.fromEntries(predictionIds.map(id => [id, { yes: 0, no: 0 }]));
}

function countsStatement(db: Database) {
    return db.prepare(`
        SELECT prediction_id, vote, COUNT(*) AS votes FROM prediction_votes
        GROUP BY prediction_id, vote
    `).bind();
}

function mineStatement(db: Database, voterKey: string) {
    return db.prepare('SELECT prediction_id, vote FROM prediction_votes WHERE voter_key = ?').bind(voterKey);
}

function predictionCounts(rows: PredictionVoteRow[]) {
    const counts = emptyCounts();
    for (const row of rows) {
        const entry = counts[row.prediction_id];
        if (entry && (row.vote === 'yes' || row.vote === 'no') && row.votes !== undefined) entry[row.vote] = Number(row.votes);
    }
    return counts;
}

function predictionMine(rows: PredictionVoteRow[]) {
    return Object.fromEntries(rows
        .filter(row => row.vote === 'yes' || row.vote === 'no')
        .map(row => [row.prediction_id, row.vote]));
}

function cloneCounts(counts: PredictionVotes['counts']) {
    return Object.fromEntries(Object.entries(counts).map(([id, value]) => [id, { ...value }]));
}

async function readCounts(db: Database) {
    const result = await countsStatement(db).all<PredictionVoteRow>();
    return predictionCounts(result.results ?? []);
}

export async function getPredictionVotes(db: Database, voterKey: string | null): Promise<PredictionVotes> {
    let cached = countsCache.get(db);
    if (!cached || cached.expiresAt <= Date.now()) {
        const version = countsVersions.get(db) ?? 0;
        const counts = await readCounts(db);
        cached = { counts, expiresAt: Date.now() + COUNTS_TTL_MS };
        if ((countsVersions.get(db) ?? 0) === version) countsCache.set(db, cached);
    }
    const mineResult = voterKey
        ? await mineStatement(db, voterKey).all<PredictionVoteRow>()
        : { results: [] };
    return {
        counts: cloneCounts(cached.counts),
        mine: predictionMine(mineResult.results ?? []),
    };
}

export async function setPredictionVote(
    db: Database,
    predictionId: string,
    voterKey: string,
    vote: PredictionVote | null,
    now = Date.now(),
): Promise<PredictionVotes> {
    const write = vote === null
        ? db.prepare('DELETE FROM prediction_votes WHERE prediction_id = ? AND voter_key = ?').bind(predictionId, voterKey)
        : db.prepare(`
            INSERT INTO prediction_votes (prediction_id, voter_key, vote, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(prediction_id, voter_key) DO UPDATE SET vote = excluded.vote, updated_at = excluded.updated_at
        `).bind(predictionId, voterKey, vote, now, now);
    invalidateCounts(db);
    let countsRows: PredictionVoteRow[] = [];
    let mineRows: PredictionVoteRow[] = [];
    try {
        const [, countsResult, mineResult] = await db.batch<PredictionVoteRow>([
            write,
            countsStatement(db),
            mineStatement(db, voterKey),
        ]);
        countsRows = countsResult?.results ?? [];
        mineRows = mineResult?.results ?? [];
    } finally {
        invalidateCounts(db);
    }
    const counts = predictionCounts(countsRows);
    return {
        counts: cloneCounts(counts),
        mine: predictionMine(mineRows),
    };
}
