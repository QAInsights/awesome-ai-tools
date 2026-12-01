import { describe, expect, test } from 'bun:test';
import {
  CLIENT_MODELS_CACHE_KEY,
  MODELS_CACHE_TTL_MS,
  buildCalculatorUrlSearch,
  formatStackSummaryText,
  formatUsd,
  loadModelsPricing,
  mergeCalculatorViewSearch,
  parseCalculatorViewFromUrl,
  parseCalculatorStateFromUrl,
} from './cost-calculator.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(k, String(v));
    },
  };
}

describe('js/cost-calculator client controller', () => {
  test('parses the selected calculator view and merges it without losing cost parameters', () => {
    const costSearch = '?team=10&seats=cursor%3ABusiness&preset=daily';
    expect(parseCalculatorViewFromUrl(costSearch)).toBe('cost');
    expect(parseCalculatorViewFromUrl(`${costSearch}&view=efficiency`)).toBe('efficiency');
    expect(mergeCalculatorViewSearch(costSearch, 'efficiency')).toBe(
      '?team=10&seats=cursor%3ABusiness&preset=daily&view=efficiency',
    );
    expect(mergeCalculatorViewSearch(`${costSearch}&view=efficiency`, 'cost')).toBe(costSearch);
  });

  test('uses preset token usage when URL values are absent or empty', () => {
    const daily = parseCalculatorStateFromUrl('');
    expect(daily.usage).toEqual({
      inputMillionsPerDevDay: 1,
      outputMillionsPerDevDay: 0.2,
      cacheHitRatio: 0.65,
      workdaysPerMonth: 22,
    });

    const agentic = parseCalculatorStateFromUrl('?preset=agentic');
    expect(agentic.preset).toBe('agentic');
    expect(agentic.usage.inputMillionsPerDevDay).toBe(3.5);
    expect(agentic.usage.outputMillionsPerDevDay).toBe(0.6);
    expect(agentic.usage.cacheHitRatio).toBe(0.75);

    const emptyValues = parseCalculatorStateFromUrl('?preset=agentic&in=&out=&cache=');
    expect(emptyValues.usage.inputMillionsPerDevDay).toBe(3.5);
    expect(emptyValues.usage.outputMillionsPerDevDay).toBe(0.6);
    expect(emptyValues.usage.cacheHitRatio).toBe(0.75);

    const custom = parseCalculatorStateFromUrl('?preset=custom&in=2&out=0.4&cache=50');
    expect(custom.usage.inputMillionsPerDevDay).toBe(2);
    expect(custom.usage.outputMillionsPerDevDay).toBe(0.4);
    expect(custom.usage.cacheHitRatio).toBe(0.5);
  });

  test('resolves renamed calculator seats and drops plans unavailable on the new tool', () => {
    const catalog = [{
      slug: 'grok-build',
      plans: [{ name: 'Plus' }, { name: 'Premium' }],
    }];
    const legacyPlan = parseCalculatorStateFromUrl('?seats=cursor%3APro', catalog);
    expect(legacyPlan.selectedSeats).toEqual([{ slug: 'grok-build', planName: undefined }]);

    const matchingPlan = parseCalculatorStateFromUrl('?seats=cursor%3APremium', catalog);
    expect(matchingPlan.selectedSeats).toEqual([{ slug: 'grok-build', planName: 'Premium' }]);
  });

  test('loads models from /api/v1/models.json, caches in localStorage, and serves client-cache within 6h TTL', async () => {
    const storage = createMemoryStorage();
    let fetchCalls = 0;

    const fetcher = async () => {
      fetchCalls += 1;
      return new Response(
        JSON.stringify({
          source: 'live',
          fetchedAt: '2026-04-17T00:00:00.000Z',
          count: 1,
          providers: ['Anthropic'],
          models: [
            {
              id: 'anthropic/claude-sonnet-4-6',
              modelId: 'claude-sonnet-4-6',
              name: 'Claude Sonnet 4.6',
              providerId: 'anthropic',
              providerName: 'Anthropic',
              cost: { input: 3, output: 15, cacheRead: 0.3 },
              context: 200000,
              outputLimit: 64000,
              reasoning: true,
              openWeights: false,
            },
          ],
        }),
        { status: 200 },
      );
    };

    const t0 = 1_700_000_000_000;
    const first = await loadModelsPricing({ storage, fetcher, now: t0 });
    expect(first.source).toBe('live');
    expect(fetchCalls).toBe(1);

    // Within 6h TTL -> served from client-cache without network call
    const second = await loadModelsPricing({ storage, fetcher, now: t0 + 120_000 });
    expect(second.source).toBe('client-cache');
    expect(fetchCalls).toBe(1);

    // Force refresh -> bypasses client-cache
    const forced = await loadModelsPricing({ storage, fetcher, now: t0 + 120_000, forceRefresh: true });
    expect(forced.source).toBe('live');
    expect(fetchCalls).toBe(2);
  });

  test('falls back to stale localStorage cache or built-in fallback when offline', async () => {
    const storage = createMemoryStorage();
    const failFetcher = async () => {
      throw new Error('offline');
    };

    // No cache + offline -> fallback snapshot
    const offlineFallback = await loadModelsPricing({ storage, fetcher: failFetcher, now: 1000 });
    expect(offlineFallback.source).toBe('fallback');
    expect(offlineFallback.models.length).toBeGreaterThan(5);

    // Seed expired cache -> should return stale-cache on network error
    storage.setItem(
      CLIENT_MODELS_CACHE_KEY,
      JSON.stringify({
        cachedAt: 1000,
        models: offlineFallback.models.slice(0, 2),
        catalog: {
          source: 'live',
          fetchedAt: '2026-04-01T00:00:00.000Z',
          count: 2,
          providers: ['Anthropic'],
          models: offlineFallback.models.slice(0, 2),
        },
      }),
    );

    const stale = await loadModelsPricing({
      storage,
      fetcher: failFetcher,
      now: 1000 + MODELS_CACHE_TTL_MS + 5000,
    });
    expect(stale.source).toBe('stale-cache');
    expect(stale.models.length).toBe(2);
  });

  test('round-trips URL state parameters (including enterprise 10k+ headcounts) and piecewise slider mapping', () => {
    const search = buildCalculatorUrlSearch({
      teamSize: 10_000,
      billingCycle: 'annual',
      preset: 'custom',
      selectedSeats: [{ slug: 'github-copilot', planName: 'Pro' }],
      selectedModels: [{ id: 'anthropic/claude-sonnet-4-6' }],
      usage: {
        inputMillionsPerDevDay: 1.5,
        outputMillionsPerDevDay: 0.3,
        cacheHitRatio: 0.7,
        workdaysPerMonth: 22,
      },
    });

    const parsed = parseCalculatorStateFromUrl(search);
    expect(parsed.teamSize).toBe(10_000);
    expect(parsed.billingCycle).toBe('annual');
    expect(parsed.preset).toBe('custom');
    expect(parsed.selectedSeats).toEqual([{ slug: 'github-copilot', planName: 'Pro' }]);
    expect(parsed.selectedModels).toEqual([{ id: 'anthropic/claude-sonnet-4-6' }]);
    expect(parsed.usage.inputMillionsPerDevDay).toBe(1.5);
    expect(parsed.usage.outputMillionsPerDevDay).toBe(0.3);
    expect(parsed.usage.cacheHitRatio).toBe(0.7);

    expect(formatUsd(1250)).toBe('$1,250');
    expect(formatUsd(19.5)).toBe('$19.50');

    const summary = formatStackSummaryText(
      {
        teamSize: 12,
        billingCycle: 'annual',
        seatMonthlyTotal: 480,
        apiMonthlyTotal: 220,
        monthlyTotal: 700,
        annualTotal: 8400,
        perDevMonthly: 58.33,
        lineItems: [
          {
            kind: 'seat',
            id: 'cursor:Business',
            name: 'Cursor',
            subtitle: 'Business ($40/user/mo)',
            category: 'AI IDEs',
            perDevMonthly: 40,
            teamMonthly: 480,
            teamAnnual: 5760,
          },
        ],
        alternatives: [],
      },
      parsed.usage,
    );
    expect(summary).toContain('AI Coding Cost Estimate (12 devs)');
    expect(summary).toContain('$700/mo');
  });
});

describe('explicit empty seats', () => {
  test('seats=none yields an empty selection marked explicit', () => {
    const state = parseCalculatorStateFromUrl('?team=10&seats=none&preset=daily');
    expect(state.selectedSeats).toEqual([]);
    expect(state.seatsExplicit).toBe(true);
  });

  test('absent seats param keeps the default pair and stays implicit', () => {
    const state = parseCalculatorStateFromUrl('?team=10');
    expect(state.selectedSeats.length).toBe(2);
    expect(state.seatsExplicit).toBe(false);
  });

  test('buildCalculatorUrlSearch emits seats=none for an empty seat list', () => {
    const qs = buildCalculatorUrlSearch({ teamSize: 10, selectedSeats: [], selectedModels: [], preset: 'daily' });
    expect(qs).toContain('seats=none');
  });

  test('models=none parses to an empty model list and round-trips', () => {
    const parsed = parseCalculatorStateFromUrl('?models=none');
    expect(parsed.selectedModels).toEqual([]);
    const qs = buildCalculatorUrlSearch({ teamSize: 1, selectedSeats: [], selectedModels: [], preset: 'daily' });
    expect(qs).toContain('models=none');
  });
});
