import { randomFromSeed } from './decor';

export interface ConfettiPiece {
    dx: number;
    dy: number;
    rotate: number;
    delay: number;
    color: 0 | 1 | 2 | 3;
}

export function confettiPieces(count: number, seed: number): ConfettiPiece[] {
    const total = Math.max(0, Number.isFinite(count) ? Math.floor(count) : 0);
    const random = randomFromSeed(seed >>> 0);
    return Array.from({ length: total }, (_, index) => {
        const angle = index / total * Math.PI * 2 + (random() - 0.5) * (Math.PI * 2 / total * 0.45);
        const x = Math.cos(angle);
        const y = Math.sin(angle) - 0.16;
        const magnitude = Math.hypot(x, y);
        const distance = 40 + random() * 70;
        return {
            dx: x / magnitude * distance,
            dy: y / magnitude * distance,
            rotate: random() * 720 - 360,
            delay: random() * 80,
            color: Math.floor(random() * 4) as 0 | 1 | 2 | 3,
        };
    });
}
