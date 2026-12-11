import { describe, expect, test } from 'bun:test';
import { confettiPieces } from './motion';

describe('calendar confetti motion', () => {
    test('returns the requested number of pieces', () => {
        expect(confettiPieces(18, 10)).toHaveLength(18);
    });

    test('is deterministic for a seed and varies across seeds', () => {
        expect(confettiPieces(18, 10)).toEqual(confettiPieces(18, 10));
        expect(confettiPieces(18, 10)).not.toEqual(confettiPieces(18, 11));
    });

    test('keeps every piece within the burst bounds and palette', () => {
        for (const piece of confettiPieces(24, 10)) {
            expect(Math.hypot(piece.dx, piece.dy)).toBeGreaterThanOrEqual(40);
            expect(Math.hypot(piece.dx, piece.dy)).toBeLessThanOrEqual(110);
            expect(piece.color).toBeGreaterThanOrEqual(0);
            expect(piece.color).toBeLessThanOrEqual(3);
        }
    });

    test('covers each quadrant for a full burst', () => {
        const quadrants = new Set(confettiPieces(18, 10).map(({ dx, dy }) =>
            `${dx < 0 ? 'left' : 'right'}-${dy < 0 ? 'up' : 'down'}`,
        ));
        expect(quadrants.size).toBe(4);
    });
});
