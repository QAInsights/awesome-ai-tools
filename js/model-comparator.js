/**
 * Client-side LLM Model Spec & Pricing Comparator engine.
 * Consumes normalized ModelPricing entries from /api/v1/models.json or SSR fallback.
 */

export const DEFAULT_WORKLOAD = Object.freeze({
    requestsPerDay: 100,
    inputTokens: 4000,
    outputTokens: 1000,
    cacheHitPercent: 30,
});

export const MAX_COMPARED_MODELS = 4;

/** Resolve per-1M-token USD rates for a request size, applying long-context tiers when exceeded. */
export function resolveTokenRates(cost, inputTokens = 0) {
    let active = cost ?? {};
    const tiers = Array.isArray(cost?.tiers) ? cost.tiers : [];
    for (const tier of tiers) {
        if (Number(tier.minInputTokens) > 0 && inputTokens > Number(tier.minInputTokens)) {
            active = tier;
        }
    }
    const input = Number(active.input) || 0;
    const output = Number(active.output) || 0;
    const cacheRead = active.cacheRead != null ? Number(active.cacheRead) : input;
    return { input, output, cacheRead };
}

/** Compute monthly USD cost for a single model under a given workload. */
export function estimateMonthlyModelCost(model, workload = DEFAULT_WORKLOAD) {
    const rpd = Math.max(0, Number(workload.requestsPerDay) || 0);
    const inTok = Math.max(0, Number(workload.inputTokens) || 0);
    const outTok = Math.max(0, Number(workload.outputTokens) || 0);
    const cachePct = Math.min(100, Math.max(0, Number(workload.cacheHitPercent) || 0)) / 100;

    const monthlyRequests = rpd * 30;
    const totalInputM = (monthlyRequests * inTok) / 1_000_000;
    const totalOutputM = (monthlyRequests * outTok) / 1_000_000;

    const { input: inputRate, output: outputRate, cacheRead: cacheRate } = resolveTokenRates(model?.cost, inTok);

    const uncachedInputCost = totalInputM * (1 - cachePct) * inputRate;
    const cachedInputCost = totalInputM * cachePct * cacheRate;
    const outputCost = totalOutputM * outputRate;
    const totalMonthly = uncachedInputCost + cachedInputCost + outputCost;

    return {
        monthlyRequests,
        inputCost: uncachedInputCost + cachedInputCost,
        outputCost,
        totalMonthly,
        perRequest: monthlyRequests > 0 ? totalMonthly / monthlyRequests : 0,
    };
}

const PREFERRED_MODEL_IDS = [
    'claude-fable-5-2',
    'gpt-6.2-astra',
    'gemini-4-neon',
    'deepseek-v4-pro',
    'grok-4.7',
    'mistral-large-4',
    'qwen4-max',
    'muse-wonder-1.0',
    'command-a-reasoning-08-2025',
    'claude-sonnet-5-5',
    'gpt-6.2-sol',
    'gemini-4-carbon',
    'deepseek-v4-flash',
];

/** Select up to `count` diverse models prioritizing latest flagship IDs, recency, and distinct providers first. */
export function pickDiverseModels(models, count = 4) {
    const byId = new Map(models.map(m => [m.id, m]));
    const byRecency = [...models].sort((a, b) =>
        (b.releaseDate || '').localeCompare(a.releaseDate || '')
        || (b.lastUpdated || '').localeCompare(a.lastUpdated || ''),
    );
    const picked = [];
    const seenIds = new Set();
    const seenProviders = new Set();

    const tryAdd = (model, requireDistinctProvider) => {
        if (!model || seenIds.has(model.id) || picked.length >= count) return;
        const prov = (model.providerId || model.provider || '').toLowerCase();
        if (requireDistinctProvider && prov && seenProviders.has(prov)) return;
        picked.push(model);
        seenIds.add(model.id);
        if (prov) seenProviders.add(prov);
    };

    for (const id of PREFERRED_MODEL_IDS) tryAdd(byId.get(id), true);
    for (const m of byRecency) tryAdd(m, true);
    for (const id of PREFERRED_MODEL_IDS) tryAdd(byId.get(id), false);
    for (const m of byRecency) tryAdd(m, false);
    return picked;
}

/** Pick up to 4 default flagship model IDs from distinct providers when available. */
export function pickDefaultModelIds(models, count = 4) {
    return pickDiverseModels(models, count).map(m => m.id);
}

/** Compare selected models, flagging token-limit incompatibility and excluding incompatible models from lowest-cost winner. */
export function compareModels(selectedModels, workload = DEFAULT_WORKLOAD) {
    const inTok = Math.max(0, Number(workload.inputTokens) || 0);
    const outTok = Math.max(0, Number(workload.outputTokens) || 0);

    const rows = selectedModels.map(model => {
        const exceedsInput = Number(model.inputLimit) > 0 && inTok > model.inputLimit;
        const exceedsOutput = Number(model.outputLimit) > 0 && outTok > model.outputLimit;
        const exceedsContext = Number(model.context) > 0 && (inTok + outTok) > model.context;
        const compatible = !exceedsInput && !exceedsOutput && !exceedsContext;
        const reasons = [];
        if (exceedsContext) reasons.push(`${formatContextTokens(model.context)} ctx`);
        if (exceedsInput) reasons.push(`${formatContextTokens(model.inputLimit)} max input`);
        if (exceedsOutput) reasons.push(`${formatContextTokens(model.outputLimit)} max output`);
        const incompatibilityReason = reasons.length ? `Exceeds ${reasons.join(' & ')}` : '';
        return {
            model,
            estimate: estimateMonthlyModelCost(model, workload),
            compatible,
            exceedsInput,
            exceedsOutput,
            exceedsContext,
            incompatibilityReason,
        };
    });

    const compatibleRows = rows.filter(r => r.compatible);
    const cheapestMonthly = compatibleRows.length ? Math.min(...compatibleRows.map(r => r.estimate.totalMonthly)) : null;
    const maxContext = rows.length ? Math.max(...rows.map(r => r.model.context || 0)) : null;

    return rows.map(row => ({
        ...row,
        isCheapest: compatibleRows.length > 1 && row.compatible && cheapestMonthly !== null && Math.abs(row.estimate.totalMonthly - cheapestMonthly) < 1e-6,
        isLargestContext: rows.length > 1 && maxContext !== null && row.model.context === maxContext,
    }));
}

export function formatUsd(value) {
    if (!Number.isFinite(value)) return '—';
    if (value === 0) return '$0.00';
    if (value < 0.01) return `$${value.toFixed(4)}`;
    if (value < 100) return `$${value.toFixed(2)}`;
    return `$${Math.round(value).toLocaleString('en-US')}`;
}

export function formatContextTokens(tokens) {
    const n = Number(tokens) || 0;
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n % 1_000_000 === 0 ? 0 : 1)}M`;
    if (n >= 1_000) return `${Math.round(n / 1_000)}K`;
    return String(n);
}

/** Export the current comparison as a clean Markdown table. */
export function buildComparisonMarkdown(comparedRows, workload = DEFAULT_WORKLOAD) {
    const header = '| Model | Provider | Input / 1M | Output / 1M | Context | Est. Monthly |';
    const sep = '| --- | --- | ---: | ---: | ---: | ---: |';
    const lines = comparedRows.map(({ model, estimate }) =>
        `| ${model.name} | ${model.provider} | ${formatUsd(model.cost.input)} | ${formatUsd(model.cost.output)} | ${formatContextTokens(model.context)} | ${formatUsd(estimate.totalMonthly)} |`,
    );
    return [
        `LLM API comparison (${workload.requestsPerDay} req/day · ${workload.inputTokens} in / ${workload.outputTokens} out · ${workload.cacheHitPercent}% cache):`,
        '',
        header,
        sep,
        ...lines,
        '',
        'Generated via https://ai.dosa.dev/tools/model-comparator',
    ].join('\n');
}
