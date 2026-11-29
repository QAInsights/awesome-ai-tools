/**
 * Client-side Context Window Visualizer engine.
 * Estimates token consumption by segment (system, files/code, history, reserved output)
 * and computes fill percentages + overflow status across LLM context windows.
 */

import { resolveTokenRates } from './model-comparator.js';

/** Fast deterministic token estimator (~4 chars/token for English prose, ~3.4 for code). */
export function estimateSegmentTokens(text, isCode = false) {
    const clean = String(text ?? '').trim();
    if (!clean) return 0;
    const charsPerToken = isCode ? 3.4 : 4.0;
    return Math.max(1, Math.ceil(clean.length / charsPerToken));
}

export function analyzeContextUsage(segments, models) {
    const systemTokens = Math.max(0, Number(segments.systemTokens) || 0);
    const codeTokens = Math.max(0, Number(segments.codeTokens) || 0);
    const historyTokens = Math.max(0, Number(segments.historyTokens) || 0);
    const reservedOutputTokens = Math.max(0, Number(segments.reservedOutputTokens) || 0);

    const inputTotal = systemTokens + codeTokens + historyTokens;
    const totalUsed = inputTotal + reservedOutputTokens;

    const results = models.map(model => {
        const limit = Math.max(1, Number(model.context) || 1);
        const inputLimit = Number(model.inputLimit) > 0 ? Number(model.inputLimit) : null;
        const outputLimit = Number(model.outputLimit) > 0 ? Number(model.outputLimit) : null;
        const pct = (totalUsed / limit) * 100;
        const remaining = limit - totalUsed;
        const overflow = remaining < 0;
        const inputOverflow = inputLimit !== null && inputTotal > inputLimit;
        const outputOverflow = outputLimit !== null && reservedOutputTokens > outputLimit;
        const status = overflow
            ? 'overflow'
            : inputOverflow
                ? 'input_overflow'
                : outputOverflow
                    ? 'output_overflow'
                    : pct >= 80
                        ? 'high'
                        : pct >= 50
                            ? 'moderate'
                            : 'healthy';

        const rates = resolveTokenRates(model?.cost, inputTotal);
        const inputCost = (inputTotal / 1_000_000) * rates.input;
        const outputCost = (reservedOutputTokens / 1_000_000) * rates.output;

        return {
            model,
            limit,
            inputLimit,
            outputLimit,
            pct,
            clampedPct: Math.min(100, pct),
            remaining,
            overflow,
            inputOverflow,
            outputOverflow,
            status,
            turnCost: inputCost + outputCost,
            shares: {
                system: Math.min(100, (systemTokens / limit) * 100),
                code: Math.min(100, (codeTokens / limit) * 100),
                history: Math.min(100, (historyTokens / limit) * 100),
                output: Math.min(100, (reservedOutputTokens / limit) * 100),
            },
        };
    });

    return {
        totals: { systemTokens, codeTokens, historyTokens, reservedOutputTokens, inputTotal, totalUsed },
        results,
    };
}

export const SAMPLE_CONTEXT_SEGMENTS = Object.freeze({
    system: 'You are a principal TypeScript engineer reviewing a Cloudflare Workers codebase. Flag security bugs, race conditions, and N+1 D1 queries with minimal diffs.',
    code: 'export async function handleRequest(req: Request, env: Env): Promise<Response> {\n  const url = new URL(req.url);\n  const slug = url.pathname.split("/").pop();\n  if (!slug) return new Response("Not found", { status: 404 });\n  const row = await env.DB.prepare("SELECT * FROM tools WHERE slug = ?").bind(slug).first();\n  return Response.json(row ?? { error: "missing" });\n}\n'.repeat(12),
    history: 'User: Can you audit our worker handler for SQL injection and caching headers?\nAssistant: Sure, please share the route handler and middleware files.',
    reservedOutputTokens: 4096,
});
