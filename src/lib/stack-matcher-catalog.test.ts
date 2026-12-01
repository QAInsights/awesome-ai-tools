import { describe, expect, test } from 'bun:test';
import { buildStackMatcherCatalog } from './stack-matcher-catalog';
import { getAllTools } from './tools';
import { CURATED_SLUGS } from '../../js/stack-matcher-data.js';

const catalog = buildStackMatcherCatalog(getAllTools());

describe('stack-matcher catalog', () => {
  test('includes every category-mapped and curated tool', () => {
    expect(Object.keys(catalog).length).toBeGreaterThan(100);
  });

  test('Grok Build is present with real seat plans', () => {
    const grokBuild = catalog['grok-build']!;
    expect(grokBuild).toBeDefined();
    expect(grokBuild.plans.length).toBeGreaterThan(0);
    expect(grokBuild.plans.every(p => p.monthlyAmount >= 1)).toBe(true);
  });

  test('non-curated Code Review tools become candidates', () => {
    const curated = new Set(CURATED_SLUGS);
    const nonCurated = Object.values(catalog).filter(
      e => e.categoryShort === 'Code Review' && !curated.has(e.slug),
    );
    expect(nonCurated.length).toBeGreaterThan(0);
    expect(catalog['open-code-review']!).toBeDefined();
  });

  test('drops junk sub-$1 plans', () => {
    const qodo = catalog['qodo-qodo']!;
    expect(qodo).toBeDefined();
    expect(qodo.plans.every(p => p.monthlyAmount >= 1)).toBe(true);
    expect(qodo.plans.length).toBe(0);
  });

  test('localHint detects self-hosted / local-first tools', () => {
    expect(catalog['aider']!.localHint).toBe(true);
  });

  test('excludes discontinued and winding-down tools', () => {
    expect(catalog['continue']).toBeUndefined();
    expect(catalog['conductor']).toBeUndefined();
  });

  test('plans are recurring per-seat units only', () => {
    const recurring = /\/(mo|month|yr|year)\b/i;
    const org = /\/(org|organization|team|company|workspace)\b/i;
    for (const entry of Object.values(catalog)) {
      for (const p of entry.plans) {
        expect(recurring.test(p.unit)).toBe(true);
        expect(org.test(p.unit)).toBe(false);
        expect(['/week', '/pack', '/credit']).not.toContain(p.unit);
      }
    }
  });
});
