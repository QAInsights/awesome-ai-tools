import { describe, expect, test } from 'bun:test';
import {
  WORKLOAD_PRESETS,
  buildCalculatorToolCatalog,
  calculateModelMonthlyCost,
  calculateStackCost,
  isPerSeatPlan,
  planMonthlyAmount,
  type ToolSeedLike,
} from './cost-calculator';
import { FALLBACK_MODEL_PRICING } from './models-pricing';

const SAMPLE_TOOLS: ToolSeedLike[] = [
  {
    slug: 'grok-build',
    name: 'Grok Build',
    company: 'X',
    category: 'AI-Native IDEs & Editors',
    categoryShort: 'AI IDEs',
    url: 'https://x.ai/build',
    enriched: {
      pricing: 'freemium',
      pricingDetail: 'Free ($0/month): limited chat; Plus ($8/month): Grok Build included; Premium ($30/month): 4x Plus usage; Super ($100/month): 15x Plus usage; Ultra ($200/month): 50x Plus usage.',
    },
  },
  {
    slug: 'windsurf',
    name: 'Windsurf',
    company: 'Codeium',
    category: 'AI-Native IDEs & Editors',
    categoryShort: 'AI IDEs',
    url: 'https://windsurf.com',
    enriched: {
      pricing: 'freemium',
      pricingDetail: 'Free tier available. Pro ($15/mo), Teams ($30/user/mo).',
    },
  },
  {
    slug: 'void',
    name: 'Void',
    company: 'Void Editor',
    category: 'AI-Native IDEs & Editors',
    categoryShort: 'AI IDEs',
    url: 'https://voideditor.com',
    enriched: {
      pricing: 'open-source',
      pricingDetail: 'Open source (Apache 2.0). Free to download, bring your own API keys (BYOK).',
    },
  },
  {
    slug: 'github-copilot',
    name: 'GitHub Copilot',
    company: 'GitHub',
    category: 'IDE Extensions & Plugins',
    categoryShort: 'IDE Plugins',
    url: 'https://github.com/features/copilot',
    enriched: {
      pricing: 'freemium',
      pricingDetail: 'Free tier. Pro ($10/mo or $100/yr), Business ($19/user/mo), Enterprise ($39/user/mo).',
    },
  },
];

describe('cost-calculator engine', () => {
  test('keeps unavailable current tools priced but never suggests them as savings picks after serialization', () => {
    for (const status of ['discontinued', 'winding-down', ' WINDING-DOWN ']) {
      const tools = SAMPLE_TOOLS.map(tool => ({
        ...tool,
        enriched: { ...tool.enriched, ...(tool.slug === 'windsurf' || tool.slug === 'void' ? { status } : {}) },
      }));
      const catalog = JSON.parse(JSON.stringify(buildCalculatorToolCatalog(tools)));
      expect(catalog.find((t: { slug: string }) => t.slug === 'windsurf').recommendationEligible).toBe(false);
      expect(catalog.find((t: { slug: string }) => t.slug === 'void').recommendationEligible).toBe(false);

      const params = {
        catalog, models: [], selectedModels: [], teamSize: 1,
        billingCycle: 'monthly' as const, usage: WORKLOAD_PRESETS.daily,
      };
      const current = calculateStackCost({ ...params, selectedSeats: [{ slug: 'windsurf', planName: 'Pro' }] });
      expect(current.seatMonthlyTotal).toBe(15);
      expect(current.lineItems.some(item => item.id === 'windsurf:Pro')).toBe(true);
      const savings = calculateStackCost({ ...params, selectedSeats: [{ slug: 'grok-build', planName: 'Premium' }] });
      expect(savings.alternatives).toEqual([]);
      expect(calculateStackCost({ ...params, selectedSeats: [] }).alternatives).toEqual([]);
    }
  });

  test('normalizes monthly and annual plan amounts and per-seat detection', () => {
    expect(planMonthlyAmount({ price: '$20', unit: '/mo' })).toBe(20);
    expect(planMonthlyAmount({ price: '$120', unit: '/yr' })).toBe(10);
    expect(isPerSeatPlan({ unit: '/user/mo', note: '' })).toBe(true);
    expect(isPerSeatPlan({ unit: '/team/mo', note: '' })).toBe(false);
    expect(isPerSeatPlan({ unit: '/mo', note: 'flat rate per organization' })).toBe(false);
  });

  test('builds calculator catalog with extracted paid plans and open-source flags', () => {
    const catalog = buildCalculatorToolCatalog(SAMPLE_TOOLS);
    expect(catalog.length).toBe(4);

    const grokBuild = catalog.find(t => t.slug === 'grok-build');
    expect(grokBuild).toBeDefined();
    expect(grokBuild?.plans.map(p => `${p.name}:${p.monthlyAmount}`)).toEqual([
      'Plus:8',
      'Premium:30',
      'Super:100',
      'Ultra:200',
    ]);
    expect(grokBuild?.entryMonthly).toBe(8);

    const voidTool = catalog.find(t => t.slug === 'void');
    expect(voidTool?.openSource).toBe(true);
    expect(voidTool?.byokFriendly).toBe(true);
    expect(voidTool?.entryMonthly).toBe(0);
  });

  test('calculates monthly LLM token costs accounting for prompt cache hits', () => {
    const sonnet = FALLBACK_MODEL_PRICING.find(m => m.id === 'claude-sonnet-5-5')!;
    const cost = calculateModelMonthlyCost(
      sonnet,
      {
        inputMillionsPerDevDay: 1.0,
        outputMillionsPerDevDay: 0.2,
        cacheHitRatio: 0.5,
        workdaysPerMonth: 20,
      },
      5,
    );

    // Per dev/month: 20M input (10M uncached @ $2 = $20, 10M cached @ $0.10 = $1) + 4M output @ $10 = $40 => $61/dev/mo
    expect(cost.perDevMonthly).toBe(61);
    expect(cost.teamMonthly).toBe(305);
    expect(cost.uncachedInputCost).toBe(100);
    expect(cost.cachedInputCost).toBe(5);
    expect(cost.outputCost).toBe(200);
  });

  test('computes combined seat + BYOK stack burn and generates ranked savings alternatives', () => {
    const catalog = buildCalculatorToolCatalog(SAMPLE_TOOLS);
    const breakdown = calculateStackCost({
      catalog,
      models: FALLBACK_MODEL_PRICING,
      selectedSeats: [
        { slug: 'grok-build', planName: 'Premium' },
        { slug: 'github-copilot', planName: 'Business' },
      ],
      selectedModels: [{ id: 'claude-opus-5-5', share: 1 }],
      teamSize: 10,
      billingCycle: 'monthly',
      usage: WORKLOAD_PRESETS.daily,
    });

    // Seats: Grok Build Premium ($30 * 10 = $300) + Copilot Business ($19 * 10 = $190) = $490/mo
    expect(breakdown.seatMonthlyTotal).toBe(490);
    expect(breakdown.apiMonthlyTotal).toBeGreaterThan(0);
    expect(breakdown.monthlyTotal).toBeCloseTo(breakdown.seatMonthlyTotal + breakdown.apiMonthlyTotal, 2);
    expect(breakdown.annualTotal).toBeCloseTo(breakdown.monthlyTotal * 12, 2);
    expect(breakdown.perDevMonthly).toBeCloseTo(breakdown.monthlyTotal / 10, 2);

    // Should suggest cheaper peer (Windsurf), OSS BYOK (Void), and lower-cost coding LLM
    const kinds = new Set(breakdown.alternatives.map(a => a.kind));
    expect(kinds.has('tool-swap')).toBe(true);
    expect(kinds.has('byok-swap')).toBe(true);
    expect(kinds.has('model-swap')).toBe(true);
    expect(breakdown.alternatives[0]!.monthlySavings).toBeGreaterThanOrEqual(
      breakdown.alternatives[breakdown.alternatives.length - 1]!.monthlySavings,
    );
    for (const alt of breakdown.alternatives) {
      if (alt.href) {
        expect(alt.href.startsWith('/tools/')).toBe(true);
      }
    }

    // With 20% negotiated discount across seats + API
    const discounted = calculateStackCost({
      catalog,
      models: FALLBACK_MODEL_PRICING,
      selectedSeats: [
        { slug: 'grok-build', planName: 'Premium' },
        { slug: 'github-copilot', planName: 'Business' },
      ],
      selectedModels: [{ id: 'claude-opus-5-5', share: 1 }],
      teamSize: 10,
      billingCycle: 'monthly',
      discountPercent: 20,
      usage: WORKLOAD_PRESETS.daily,
    });
    expect(discounted.discountPercent).toBe(20);
    expect(discounted.listMonthlyTotal).toBeCloseTo(breakdown.monthlyTotal, 2);
    expect(discounted.seatMonthlyTotal).toBe(392); // $490 * 0.8
    expect(discounted.monthlyTotal).toBeCloseTo(breakdown.monthlyTotal * 0.8, 1);
    expect(discounted.discountMonthlySavings).toBeCloseTo(breakdown.monthlyTotal * 0.2, 1);
    expect(discounted.unresolvedModelIds).toEqual([]);
  });

  test('reports unresolved model selections explicitly instead of silently dropping them', () => {
    const catalog = buildCalculatorToolCatalog(SAMPLE_TOOLS);
    const breakdown = calculateStackCost({
      catalog,
      models: FALLBACK_MODEL_PRICING,
      selectedSeats: [],
      selectedModels: [{ id: 'removed-legacy-model', share: 1 }],
      teamSize: 5,
      billingCycle: 'monthly',
      usage: WORKLOAD_PRESETS.daily,
    });
    expect(breakdown.unresolvedModelIds).toEqual(['removed-legacy-model']);
    expect(breakdown.lineItems).toHaveLength(1);
    expect(breakdown.lineItems[0]?.unavailable).toBe(true);
    expect(breakdown.lineItems[0]?.id).toBe('removed-legacy-model');
  });
});
