import { describe, expect, test } from 'bun:test';
import { decodeBets, encodeBets } from './prediction-bets.js';
import { EVENTS } from '../src/lib/calendar/data';

describe('prediction bets codec', () => {
    test('round-trips votes in ascending prediction-ID order', () => {
        const ids = ['prediction-z', 'prediction-a', 'prediction-m'];
        const mine = { 'prediction-z': 'no', 'prediction-a': 'yes', 'prediction-m': 'no' };
        const hash = encodeBets(mine, ids);
        expect(hash).toBe('#v1:ynn');
        expect(decodeBets(hash, ids)).toEqual(mine);
    });

    test('encodes unvoted predictions with dashes', () => {
        expect(encodeBets({ 'prediction-a': 'yes' }, ['prediction-b', 'prediction-a', 'prediction-c']))
            .toBe('#v1:y--');
        expect(decodeBets('#v1:y--', ['prediction-c', 'prediction-b', 'prediction-a']))
            .toEqual({ 'prediction-a': 'yes' });
    });

    test('uses one slot for each of the nine 2027 predictions', () => {
        const ids = EVENTS.filter(event => event.confidence === 'prediction').map(event => event.id);
        expect(ids).toHaveLength(9);
        expect(encodeBets({}, ids)).toBe('#v1:---------');
    });

    test('rejects invalid versions, lengths, and vote codes', () => {
        const ids = ['prediction-a', 'prediction-b'];
        expect(decodeBets('#v2:yn', ids)).toBeNull();
        expect(decodeBets('#v1:y', ids)).toBeNull();
        expect(decodeBets('#v1:yxx', ids)).toBeNull();
        expect(decodeBets('#v1:y?', ids)).toBeNull();
    });
});
