/**
 * Live & fallback LLM token pricing from https://models.dev/api.json.
 *
 * Normalizes the ~2 MB upstream catalog into a compact ~20 KB list of coding
 * and reasoning models with per-1M-token USD pricing and context limits.
 */

export const MODELS_DEV_API_URL = 'https://models.dev/api.json';
export const MODELS_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

export interface ContextPricingTier {
    /** Prompt/input token threshold (> minInputTokens) where this tier applies. */
    minInputTokens: number;
    input: number;
    output: number;
    cacheRead: number | null;
    cacheWrite: number | null;
}

export interface ModelTokenCost {
    /** USD per 1M uncached input tokens */
    input: number;
    /** USD per 1M output tokens */
    output: number;
    /** USD per 1M cached input tokens (if supported by provider) */
    cacheRead: number | null;
    /** USD per 1M cache-write tokens (if supported by provider) */
    cacheWrite: number | null;
    /** Optional higher-cost tiers for long-context requests, sorted ascending by minInputTokens. */
    tiers?: readonly ContextPricingTier[];
}

export interface ModelPricing {
    id: string;
    canonicalId: string;
    name: string;
    providerId: string;
    provider: string;
    context: number;
    inputLimit?: number | null;
    outputLimit: number;
    reasoning: boolean;
    openWeights: boolean;
    releaseDate: string;
    lastUpdated: string;
    cost: ModelTokenCost;
}

export type NormalizedModelPricing = ModelPricing;

export interface ModelCatalogResponse {
    source: 'models.dev' | 'fallback';
    fetchedAt: string;
    ttlSeconds: number;
    count: number;
    providers: string[];
    models: ModelPricing[];
}

export const PROVIDER_LABELS: Readonly<Record<string, string>> = Object.freeze({
    anthropic: 'Anthropic',
    openai: 'OpenAI',
    google: 'Google',
    deepseek: 'DeepSeek',
    xai: 'xAI',
    mistral: 'Mistral',
    meta: 'Meta',
    alibaba: 'Qwen (Alibaba)',
    cohere: 'Cohere',
    amazon: 'Amazon Bedrock',
});

const EXCLUDE_MODEL_PATTERNS = [
    /image/i,
    /audio/i,
    /embed/i,
    /vision(?!.*text)/i,
    /tts/i,
    /whisper/i,
    /dall-e/i,
    /realtime/i,
    /translation/i,
    /asr/i,
    /moderation/i,
    /guard/i,
    /preview-\d{2}-\d{2}$/i,
];

import { FALLBACK_MODEL_PRICING } from './models-pricing-fallback';

export { FALLBACK_MODEL_PRICING };

function finiteNonNegative(value: unknown): number | null {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

function parseContextTiers(costObj: Record<string, unknown>): ContextPricingTier[] {
    const out: ContextPricingTier[] = [];
    if (Array.isArray(costObj.tiers)) {
        for (const raw of costObj.tiers) {
            if (!raw || typeof raw !== 'object') continue;
            const entry = raw as Record<string, unknown>;
            const tierMeta = (entry.tier ?? {}) as Record<string, unknown>;
            const minInput = finiteNonNegative(tierMeta.size);
            const input = finiteNonNegative(entry.input);
            const output = finiteNonNegative(entry.output);
            if (tierMeta.type !== 'context' || !minInput || input === null || output === null) continue;
            out.push({
                minInputTokens: minInput,
                input,
                output,
                cacheRead: finiteNonNegative(entry.cache_read),
                cacheWrite: finiteNonNegative(entry.cache_write),
            });
        }
    } else if (costObj.context_over_200k && typeof costObj.context_over_200k === 'object') {
        const over = costObj.context_over_200k as Record<string, unknown>;
        const input = finiteNonNegative(over.input);
        const output = finiteNonNegative(over.output);
        if (input !== null && output !== null) {
            out.push({
                minInputTokens: 200_000,
                input,
                output,
                cacheRead: finiteNonNegative(over.cache_read),
                cacheWrite: finiteNonNegative(over.cache_write),
            });
        }
    }
    return out.sort((a, b) => a.minInputTokens - b.minInputTokens);
}

export function buildFallbackModelCatalog(fetchedAt = new Date().toISOString()): ModelCatalogResponse {
    const models = [...FALLBACK_MODEL_PRICING];
    const providers = [...new Set(models.map(m => m.provider))].sort((a, b) => a.localeCompare(b));
    return {
        source: 'fallback',
        fetchedAt,
        ttlSeconds: Math.floor(MODELS_CACHE_TTL_MS / 1000),
        count: models.length,
        providers,
        models,
    };
}

/**
 * Transform the raw https://models.dev/api.json payload into a normalized
 * ModelCatalogResponse. Falls back to FALLBACK_MODEL_PRICING if the input
 * yields no valid paid text models.
 */
export function normalizeModelsDevCatalog(raw: unknown, fetchedAt = new Date().toISOString()): ModelCatalogResponse {
    if (!raw || typeof raw !== 'object') {
        return buildFallbackModelCatalog(fetchedAt);
    }

    const candidates: ModelPricing[] = [];

    for (const [providerId, providerValue] of Object.entries(raw as Record<string, unknown>)) {
        const providerLabel = PROVIDER_LABELS[providerId];
        if (!providerLabel || !providerValue || typeof providerValue !== 'object') continue;

        const modelsMap = (providerValue as { models?: unknown }).models;
        if (!modelsMap || typeof modelsMap !== 'object') continue;

        for (const [modelKey, modelValue] of Object.entries(modelsMap as Record<string, unknown>)) {
            if (!modelValue || typeof modelValue !== 'object') continue;
            const model = modelValue as Record<string, unknown>;

            const id = typeof model.id === 'string' && model.id ? model.id : modelKey;
            const name = typeof model.name === 'string' && model.name ? model.name : id;

            const modalities = (model.modalities ?? {}) as { input?: unknown; output?: unknown };
            const inputModalities = Array.isArray(modalities.input) ? modalities.input : [];
            const outputModalities = Array.isArray(modalities.output) ? modalities.output : [];
            if (!inputModalities.includes('text') || !outputModalities.includes('text')) continue;
            if (outputModalities.length === 1 && (outputModalities[0] === 'image' || outputModalities[0] === 'audio')) {
                continue;
            }
            if (EXCLUDE_MODEL_PATTERNS.some(pattern => pattern.test(id) || pattern.test(name))) {
                continue;
            }

            const limit = (model.limit ?? {}) as { context?: unknown; input?: unknown; output?: unknown };
            const context = finiteNonNegative(limit.context) ?? 0;
            if (context < 8_192) continue;
            const inputLimit = finiteNonNegative(limit.input);
            const outputLimit = finiteNonNegative(limit.output) ?? 0;

            const costObj = (model.cost ?? {}) as Record<string, unknown>;
            const inputCost = finiteNonNegative(costObj.input);
            const outputCost = finiteNonNegative(costObj.output);
            if (inputCost === null || outputCost === null) continue;
            if (inputCost === 0 && outputCost === 0) continue;

            const cacheRead = finiteNonNegative(costObj.cache_read);
            const cacheWrite = finiteNonNegative(costObj.cache_write);
            const tiers = parseContextTiers(costObj);
            const canonicalId =
                typeof model.canonical_model_id === 'string' && model.canonical_model_id
                    ? model.canonical_model_id
                    : `${providerId}/${id}`;

            candidates.push({
                id,
                canonicalId,
                name,
                providerId,
                provider: providerLabel,
                context,
                ...(inputLimit && inputLimit > 0 ? { inputLimit } : {}),
                outputLimit,
                reasoning: Boolean(model.reasoning),
                openWeights: Boolean(model.open_weights),
                releaseDate: typeof model.release_date === 'string' ? model.release_date : '',
                lastUpdated: typeof model.last_updated === 'string' ? model.last_updated : '',
                cost: {
                    input: inputCost,
                    output: outputCost,
                    cacheRead,
                    cacheWrite,
                    ...(tiers.length ? { tiers } : {}),
                },
            });
        }
    }

    if (!candidates.length) {
        return buildFallbackModelCatalog(fetchedAt);
    }

    const dedupedMap = new Map<string, ModelPricing>();
    for (const item of candidates) {
        const key = `${item.providerId}::${item.name.toLowerCase()}`;
        const prev = dedupedMap.get(key);
        if (!prev || item.lastUpdated > prev.lastUpdated || item.context > prev.context) {
            dedupedMap.set(key, item);
        }
    }

    const models = [...dedupedMap.values()].sort(
        (a, b) => a.provider.localeCompare(b.provider) || a.name.localeCompare(b.name)
    );
    const providers = [...new Set(models.map(m => m.provider))].sort((a, b) => a.localeCompare(b));

    return {
        source: 'models.dev',
        fetchedAt,
        ttlSeconds: Math.floor(MODELS_CACHE_TTL_MS / 1000),
        count: models.length,
        providers,
        models,
    };
}

let cachedCatalog: { expiresAt: number; data: ModelCatalogResponse } | null = null;

export function resetModelsPricingCache(): void {
    cachedCatalog = null;
}

export async function fetchModelsPricingCatalog({
    fetcher = globalThis.fetch,
    now = Date.now(),
    forceRefresh = false,
}: {
    fetcher?: typeof fetch;
    now?: number;
    forceRefresh?: boolean;
} = {}): Promise<ModelCatalogResponse> {
    if (!forceRefresh && cachedCatalog && cachedCatalog.expiresAt > now) {
        return cachedCatalog.data;
    }

    const fetchedAt = new Date(now).toISOString();
    try {
        const response = await fetcher(MODELS_DEV_API_URL, {
            signal: AbortSignal.timeout(8_000),
            // Cloudflare Worker upstream edge cache hint (ignored outside Workers)
            cf: { cacheTtl: Math.floor(MODELS_CACHE_TTL_MS / 1000), cacheEverything: true },
        } as RequestInit);

        if (!response.ok) {
            throw new Error(`models.dev returned HTTP ${response.status}`);
        }
        const raw = await response.json();
        const catalog = normalizeModelsDevCatalog(raw, fetchedAt);
        cachedCatalog = {
            expiresAt: now + MODELS_CACHE_TTL_MS,
            data: catalog,
        };
        return catalog;
    } catch {
        if (cachedCatalog) {
            return cachedCatalog.data;
        }
        return buildFallbackModelCatalog(fetchedAt);
    }
}
