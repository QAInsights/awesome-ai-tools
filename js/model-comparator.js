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
    let activeTierMin = null;
    const tiers = Array.isArray(cost?.tiers) ? cost.tiers : [];
    for (const tier of tiers) {
        if (Number(tier.minInputTokens) > 0 && inputTokens > Number(tier.minInputTokens)) {
            active = tier;
            activeTierMin = Number(tier.minInputTokens);
        }
    }
    const input = Number(active.input) || 0;
    const output = Number(active.output) || 0;
    const cacheRead = active.cacheRead != null ? Number(active.cacheRead) : input;
    return { input, output, cacheRead, tiered: activeTierMin !== null, activeTierMin };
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

    const rates = resolveTokenRates(model?.cost, inTok);
    const { input: inputRate, output: outputRate, cacheRead: cacheRate } = rates;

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
        rates,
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

/** Group models by provider (alphabetical), with each provider's models sorted newest-first. */
export function groupModelsByProvider(models) {
    const map = new Map();
    for (const m of models) {
        const provider = m.provider || m.providerId || 'Other';
        const list = map.get(provider) ?? [];
        list.push(m);
        map.set(provider, list);
    }
    const entries = [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    return entries.map(([provider, list]) => ({
        provider,
        models: [...list].sort((a, b) =>
            (b.releaseDate || '').localeCompare(a.releaseDate || '')
            || (b.lastUpdated || '').localeCompare(a.lastUpdated || '')
            || (a.name || '').localeCompare(b.name || ''),
        ),
    }));
}

/** Resolve a comparison slot against provider groups, preserving an explicit empty optional slot. */
export function resolveProviderModelSelection(slot, providerGroups, { allowEmpty = false } = {}) {
    const groupMap = new Map((providerGroups || []).map(g => [g.provider, g.models]));
    const fallbackGroup = providerGroups?.[0];
    let provider = slot?.provider ?? '';
    let models = groupMap.get(provider);
    if (!models?.length) {
        provider = fallbackGroup?.provider ?? '';
        models = fallbackGroup?.models ?? [];
    }
    const explicitlyEmpty = allowEmpty && slot?.modelId === '';
    const model = explicitlyEmpty ? null : (models.find(m => m.id === slot?.modelId) ?? models[0] ?? null);
    return { provider, models, model, explicitlyEmpty };
}

/** Human-readable catalog provenance shown in the comparator header. */
export function catalogSourceNote(count, source) {
    return source === 'models.dev' ? `${count} live models (models.dev)` : `${count} fallback models`;
}

/** Derive a compact 2-line Apple-style chip badge ({ code, sub }) for any LLM model. */
export function formatModelChipBadge(model) {
    const name = String(model?.name ?? model?.id ?? '').trim();
    const prov = String(model?.provider ?? '').toUpperCase().replace(/\s*\([^)]*\)/, '').slice(0, 7);
    const claude = name.match(/Claude\s+([A-Za-z]+)\s+(\d+(?:\.\d+)?)/i);
    if (claude) return { code: `${claude[1][0].toUpperCase()}${claude[2]}`, sub: 'CLAUDE' };
    const gpt = name.match(/GPT[- ]?(\d+(?:\.\d+)?)(?:\s+([A-Za-z]+))?/i);
    if (gpt) return { code: gpt[1], sub: (gpt[2] || 'GPT').toUpperCase().slice(0, 7) };
    const gemini = name.match(/Gemini\s+(\d+(?:\.\d+)?)(?:\s+([A-Za-z]+))?/i);
    if (gemini) return { code: `G${gemini[1]}`, sub: (gemini[2] || 'GEMINI').toUpperCase().slice(0, 7) };
    const deepseek = name.match(/DeepSeek\s+([VR]\d+(?:\.\d+)?)(?:\s+([A-Za-z]+))?/i);
    if (deepseek) return { code: deepseek[1].toUpperCase(), sub: (deepseek[2] || 'DEEPSEEK').toUpperCase().slice(0, 7) };
    const grok = name.match(/Grok\s+(\d+(?:\.\d+)?)/i);
    if (grok) return { code: grok[1], sub: 'GROK' };
    const qwen = name.match(/Qwen\s*(\d+(?:\.\d+)?)(?:\s+([A-Za-z]+))?/i);
    if (qwen) return { code: `Q${qwen[1]}`, sub: (qwen[2] || 'QWEN').toUpperCase().slice(0, 7) };
    const version = name.match(/(\d+(?:\.\d+)?)/);
    const firstWord = (name.split(/\s+/)[0] || 'AI').toUpperCase();
    return {
        code: version ? `${firstWord[0]}${version[1]}`.slice(0, 5) : firstWord.slice(0, 4),
        sub: prov || 'LLM',
    };
}

/** Export the current comparison as a clean Markdown table. */
export function buildComparisonMarkdown(comparedRows, workload = DEFAULT_WORKLOAD) {
    const header = '| Model | Provider | Input / 1M | Output / 1M | Context | Est. Monthly |';
    const sep = '| --- | --- | ---: | ---: | ---: | ---: |';
    const lines = comparedRows.map(({ model, estimate }) => {
        const inRate = estimate?.rates?.input ?? model.cost.input;
        const outRate = estimate?.rates?.output ?? model.cost.output;
        return `| ${model.name} | ${model.provider} | ${formatUsd(inRate)} | ${formatUsd(outRate)} | ${formatContextTokens(model.context)} | ${formatUsd(estimate.totalMonthly)} |`;
    });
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
