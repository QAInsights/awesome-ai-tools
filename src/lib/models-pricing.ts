/**
 * Live & fallback LLM token pricing from https://models.dev/api.json.
 *
 * Normalizes the ~2 MB upstream catalog into a compact ~20 KB list of coding
 * and reasoning models with per-1M-token USD pricing and context limits.
 */

export const MODELS_DEV_API_URL = 'https://models.dev/api.json';
export const MODELS_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

export interface ModelTokenCost {
    /** USD per 1M uncached input tokens */
    input: number;
    /** USD per 1M output tokens */
    output: number;
    /** USD per 1M cached input tokens (if supported by provider) */
    cacheRead: number | null;
    /** USD per 1M cache-write tokens (if supported by provider) */
    cacheWrite: number | null;
}

export interface ModelPricing {
    id: string;
    canonicalId: string;
    name: string;
    providerId: string;
    provider: string;
    context: number;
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

export const FALLBACK_MODEL_PRICING: readonly ModelPricing[] = Object.freeze([
    {
        id: 'claude-fable-5-2',
        canonicalId: 'anthropic/claude-fable-5-2',
        name: 'Claude Fable 5.2',
        providerId: 'anthropic',
        provider: 'Anthropic',
        context: 1_000_000,
        outputLimit: 128_000,
        reasoning: true,
        openWeights: false,
        releaseDate: '2026-11-09',
        lastUpdated: '2026-11-09',
        cost: { input: 8, output: 40, cacheRead: 0.2, cacheWrite: 10 },
    },
    {
        id: 'claude-opus-5-5',
        canonicalId: 'anthropic/claude-opus-5-5',
        name: 'Claude Opus 5.5',
        providerId: 'anthropic',
        provider: 'Anthropic',
        context: 1_000_000,
        outputLimit: 128_000,
        reasoning: true,
        openWeights: false,
        releaseDate: '2026-09-22',
        lastUpdated: '2026-09-22',
        cost: { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
    },
    {
        id: 'claude-sonnet-5-5',
        canonicalId: 'anthropic/claude-sonnet-5-5',
        name: 'Claude Sonnet 5.5',
        providerId: 'anthropic',
        provider: 'Anthropic',
        context: 1_000_000,
        outputLimit: 128_000,
        reasoning: true,
        openWeights: false,
        releaseDate: '2026-09-28',
        lastUpdated: '2026-09-28',
        cost: { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
    },
    {
        id: 'claude-haiku-5-5',
        canonicalId: 'anthropic/claude-haiku-5-5',
        name: 'Claude Haiku 5.5',
        providerId: 'anthropic',
        provider: 'Anthropic',
        context: 1_000_000,
        outputLimit: 128_000,
        reasoning: true,
        openWeights: false,
        releaseDate: '2026-10-07',
        lastUpdated: '2026-10-07',
        cost: { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
    },
    {
        id: 'gpt-6.2-astra',
        canonicalId: 'openai/gpt-6.2-astra',
        name: 'GPT-6.2 Astra',
        providerId: 'openai',
        provider: 'OpenAI',
        context: 1_050_000,
        outputLimit: 128_000,
        reasoning: true,
        openWeights: false,
        releaseDate: '2026-11-17',
        lastUpdated: '2026-11-17',
        cost: { input: 8, output: 40, cacheRead: 0.4, cacheWrite: 10 },
    },
    {
        id: 'gpt-6.2-sol',
        canonicalId: 'openai/gpt-6.2-sol',
        name: 'GPT-6.2 Sol',
        providerId: 'openai',
        provider: 'OpenAI',
        context: 1_050_000,
        outputLimit: 128_000,
        reasoning: true,
        openWeights: false,
        releaseDate: '2026-11-17',
        lastUpdated: '2026-11-17',
        cost: { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
    },
    {
        id: 'gemini-4-neon',
        canonicalId: 'google/gemini-4-neon',
        name: 'Gemini 4 Neon',
        providerId: 'google',
        provider: 'Google',
        context: 1_048_576,
        outputLimit: 65_536,
        reasoning: true,
        openWeights: false,
        releaseDate: '2026-11-18',
        lastUpdated: '2026-11-18',
        cost: { input: 3, output: 15, cacheRead: 0.15, cacheWrite: null },
    },
    {
        id: 'gemini-4-hydrogen',
        canonicalId: 'google/gemini-4-hydrogen',
        name: 'Gemini 4 Hydrogen',
        providerId: 'google',
        provider: 'Google',
        context: 1_048_576,
        outputLimit: 65_536,
        reasoning: true,
        openWeights: false,
        releaseDate: '2026-11-12',
        lastUpdated: '2026-11-12',
        cost: { input: 1.5, output: 7.5, cacheRead: 0.075, cacheWrite: null },
    },
    {
        id: 'deepseek-v4-pro',
        canonicalId: 'deepseek/deepseek-v4-pro',
        name: 'DeepSeek V4 Pro',
        providerId: 'deepseek',
        provider: 'DeepSeek',
        context: 1_048_576,
        outputLimit: 393_216,
        reasoning: true,
        openWeights: true,
        releaseDate: '2026-08-13',
        lastUpdated: '2026-08-22',
        cost: { input: 0.66, output: 1.98, cacheRead: 0.022, cacheWrite: null },
    },
    {
        id: 'deepseek-v4-flash',
        canonicalId: 'deepseek/deepseek-v4-flash',
        name: 'DeepSeek V4 Flash',
        providerId: 'deepseek',
        provider: 'DeepSeek',
        context: 1_048_576,
        outputLimit: 393_216,
        reasoning: true,
        openWeights: true,
        releaseDate: '2026-10-17',
        lastUpdated: '2026-10-17',
        cost: { input: 0.15, output: 0.6, cacheRead: 0.003, cacheWrite: null },
    },
    {
        id: 'grok-4.7',
        canonicalId: 'xai/grok-4.7',
        name: 'Grok 4.7',
        providerId: 'xai',
        provider: 'xAI',
        context: 500_000,
        outputLimit: 500_000,
        reasoning: true,
        openWeights: false,
        releaseDate: '2026-09-21',
        lastUpdated: '2026-09-21',
        cost: { input: 2, output: 6, cacheRead: 0.5, cacheWrite: null },
    },
    {
        id: 'mistral-large-4',
        canonicalId: 'mistral/mistral-large-4',
        name: 'Mistral Large 4',
        providerId: 'mistral',
        provider: 'Mistral',
        context: 1_048_576,
        outputLimit: 262_144,
        reasoning: true,
        openWeights: true,
        releaseDate: '2026-10-05',
        lastUpdated: '2026-10-05',
        cost: { input: 0.7, output: 2.1, cacheRead: 0.07, cacheWrite: null },
    },
    {
        id: 'qwen4-max',
        canonicalId: 'alibaba/qwen4-max',
        name: 'Qwen4 Max',
        providerId: 'alibaba',
        provider: 'Qwen (Alibaba)',
        context: 1_000_000,
        outputLimit: 262_144,
        reasoning: true,
        openWeights: false,
        releaseDate: '2026-11-16',
        lastUpdated: '2026-11-16',
        cost: { input: 1.5, output: 4.5, cacheRead: 0.075, cacheWrite: 1.875 },
    },
    {
        id: 'muse-wonder-1.0',
        canonicalId: 'meta/muse-wonder-1.0',
        name: 'Muse Wonder',
        providerId: 'meta',
        provider: 'Meta',
        context: 1_048_576,
        outputLimit: 131_072,
        reasoning: true,
        openWeights: false,
        releaseDate: '2026-10-12',
        lastUpdated: '2026-10-12',
        cost: { input: 4, output: 20, cacheRead: 0.2, cacheWrite: null },
    },
    {
        id: 'command-a-reasoning-08-2025',
        canonicalId: 'cohere/command-a-reasoning-08-2025',
        name: 'Command A Reasoning',
        providerId: 'cohere',
        provider: 'Cohere',
        context: 256_000,
        outputLimit: 32_000,
        reasoning: true,
        openWeights: true,
        releaseDate: '2025-08-21',
        lastUpdated: '2025-08-21',
        cost: { input: 2.5, output: 10, cacheRead: null, cacheWrite: null },
    },
]);

function finiteNonNegative(value: unknown): number | null {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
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

            const limit = (model.limit ?? {}) as { context?: unknown; output?: unknown };
            const context = finiteNonNegative(limit.context) ?? 0;
            if (context < 8_192) continue;
            const outputLimit = finiteNonNegative(limit.output) ?? 0;

            const costObj = (model.cost ?? {}) as Record<string, unknown>;
            const inputCost = finiteNonNegative(costObj.input);
            const outputCost = finiteNonNegative(costObj.output);
            if (inputCost === null || outputCost === null) continue;
            if (inputCost === 0 && outputCost === 0) continue;

            const cacheRead = finiteNonNegative(costObj.cache_read);
            const cacheWrite = finiteNonNegative(costObj.cache_write);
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
