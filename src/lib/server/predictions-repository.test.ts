import { expect, test } from 'bun:test';
import { createTestDatabase } from './test-d1-adapter';
import { getPredictionVotes, setPredictionVote } from './predictions-repository';

const prediction = 'prediction-agentic-bills';

test('sets yes, changes to no, and removes a prediction vote in one write/read batch', async () => {
    const { db, sqlite } = createTestDatabase();
    const batch = db.batch.bind(db);
    const sizes: number[] = [];
    db.batch = (statements => { sizes.push(statements.length); return batch(statements); }) as typeof db.batch;
    try {
        const empty = await getPredictionVotes(db, null);
        expect(empty.counts[prediction]).toEqual({ yes: 0, no: 0 });
        expect(Object.keys(empty.counts)).toHaveLength(9);
        expect(empty.mine).toEqual({});
        expect(await setPredictionVote(db, prediction, 'g:1', 'yes', 100)).toMatchObject({
            counts: { [prediction]: { yes: 1, no: 0 } },
            mine: { [prediction]: 'yes' },
        });
        expect(await setPredictionVote(db, prediction, 'g:1', 'no', 200)).toMatchObject({
            counts: { [prediction]: { yes: 0, no: 1 } },
            mine: { [prediction]: 'no' },
        });
        expect(await setPredictionVote(db, prediction, 'g:1', null, 300)).toMatchObject({
            counts: { [prediction]: { yes: 0, no: 0 } },
            mine: {},
        });
        expect(sizes).toEqual([3, 3, 3]);
        expect(sqlite.query('SELECT COUNT(*) AS n FROM prediction_votes').get()).toEqual({ n: 0 });
    } finally {
        sqlite.close();
    }
});

test('counts independent voters and reads mine fresh while zero-filling every prediction', async () => {
    const { db, sqlite } = createTestDatabase();
    try {
        await setPredictionVote(db, prediction, 'g:1', 'yes');
        await setPredictionVote(db, prediction, 'g:2', 'no');
        const first = await getPredictionVotes(db, 'g:1');
        expect(first.counts[prediction]).toEqual({ yes: 1, no: 1 });
        expect(first.mine).toEqual({ [prediction]: 'yes' });
        expect(Object.keys(first.counts)).toHaveLength(9);
        expect(first.counts['prediction-agi-2027']).toEqual({ yes: 0, no: 0 });
        expect((await getPredictionVotes(db, 'g:2')).mine).toEqual({ [prediction]: 'no' });
    } finally {
        sqlite.close();
    }
});

test('caches only counts and invalidates the count cache on writes', async () => {
    const { db, sqlite } = createTestDatabase();
    const prepare = db.prepare.bind(db);
    let countQueries = 0;
    let mineQueries = 0;
    db.prepare = sql => {
        if (sql.includes('GROUP BY prediction_id, vote')) countQueries++;
        if (sql.includes('WHERE voter_key')) mineQueries++;
        return prepare(sql);
    };
    try {
        await getPredictionVotes(db, 'g:1');
        await getPredictionVotes(db, 'g:2');
        expect(countQueries).toBe(1);
        expect(mineQueries).toBe(2);
        await setPredictionVote(db, prediction, 'g:1', 'yes');
        await getPredictionVotes(db, 'g:1');
        expect(countQueries).toBe(3);
        expect(mineQueries).toBe(4);
    } finally {
        sqlite.close();
    }
});

test('rolls back a batch write if the counts reread fails', async () => {
    const { db, sqlite } = createTestDatabase();
    const prepare = db.prepare.bind(db);
    db.prepare = sql => prepare(sql.includes('GROUP BY') ? 'SELECT * FROM missing_table' : sql);
    try {
        await expect(setPredictionVote(db, prediction, 'g:1', 'yes')).rejects.toThrow();
        expect(sqlite.query('SELECT COUNT(*) AS n FROM prediction_votes').get()).toEqual({ n: 0 });
    } finally {
        sqlite.close();
    }
});
