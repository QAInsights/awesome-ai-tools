import { describe, expect, test } from 'bun:test';
import { isOrderStale, topByZaps } from './home-page.js';

describe('home zap order', () => {
    test('keeps the server order while it matches live counts', () => {
        expect(isOrderStale(['a', 'b'], { a: 3, b: 1, c: 1 })).toBe(false);
    });

    test('detects a swap and a new entrant', () => {
        expect(isOrderStale(['a', 'b'], { a: 1, b: 2 })).toBe(true);
        expect(isOrderStale(['a', 'b'], { a: 3, b: 1, c: 2 })).toBe(true);
    });

    test('ranks by zaps and keeps catalog order on ties', () => {
        const tools = ['One', 'Two', 'Three'].map(name => ({ name, company: 'Co' }));
        const counts = { 'co-three': 5 };
        expect(topByZaps(tools, id => counts[id] ?? 0, 2).map(tool => tool.name)).toEqual(['Three', 'One']);
    });
});
