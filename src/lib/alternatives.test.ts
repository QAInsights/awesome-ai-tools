import { describe, expect, test } from 'bun:test';
import { getAllTools, getAlternativesFor, getToolBySlug, type Tool } from './tools';
import { getAlternativesPageTools, getRankedAlternativesFor, getTopComparedTools, hasAlternativesPage, rankAlternatives } from './compare';
import { alternativePriceLabel, bestAlternativeAnswer, blogPostsLinkingTo, buildAlternativesSeo, getSwitchGuidance, openSourceLabel, switchReason, whySwitch } from './alternatives';

function makeTool(slug: string, enriched: Partial<NonNullable<Tool['enriched']>> | null = {}, notes = 'A coding tool.'): Tool {
    return {
        slug,
        name: slug.charAt(0).toUpperCase() + slug.slice(1),
        company: 'Acme',
        category: 'Terminal & CLI Agents',
        categoryClean: 'Terminal & CLI Agents',
        categoryShort: 'CLI Agents',
        notes,
        url: 'https://example.com',
        enriched: enriched === null ? null : { slug, ...enriched },
    };
}

describe('alternatives pages', () => {
    test('every tool with a same-category alternative gets a page, most-compared first', () => {
        const pages = getAlternativesPageTools();
        const expected = getAllTools().filter(t => getAlternativesFor(t).length > 0);
        expect(pages.length).toBe(expected.length);
        expect(new Set(pages.map(t => t.slug)).size).toBe(pages.length);
        const top = getTopComparedTools();
        expect(pages.slice(0, top.length).map(t => t.slug)).toEqual(top.map(t => t.slug));
        for (const t of expected) expect(hasAlternativesPage(t.slug)).toBe(true);
        expect(hasAlternativesPage('not-a-tool')).toBe(false);
    });

    test('ranking puts tools with a compare page first and keeps order otherwise', () => {
        const alts = ['a', 'b', 'c', 'd'].map(s => makeTool(s));
        expect(rankAlternatives(alts, new Set(['c', 'a'])).map(t => t.slug)).toEqual(['a', 'c', 'b', 'd']);
    });

    test('visitor picks lead in count order, deduplicate category peers, and allow active cross-category tools', () => {
        const graphify = getToolBySlug('graphify')!;
        const top = getRankedAlternativesFor(graphify).slice(0, 3).map(t => t.slug);
        expect(top.slice(0, 2).sort()).toEqual(['graphicle', 'okf-agent-memory']);
        expect(top[2]).toBe('greptile');
        const ranked = getRankedAlternativesFor(graphify, { greptile: 5, zed: 20 });
        expect(ranked.slice(0, 2).map(t => t.slug)).toEqual(['zed', 'greptile']);
        expect(ranked.slice(2)).toEqual(getRankedAlternativesFor(graphify, {}).filter(t => t.slug !== 'greptile'));
        expect(ranked.filter(t => t.slug === 'greptile')).toHaveLength(1);
    });

    test('ranking falls back unchanged with no eligible picks', () => {
        const graphify = getToolBySlug('graphify')!;
        expect(getRankedAlternativesFor(graphify, { 'unknown-pick': 20, conductor: 10, graphify: 7 }))
            .toEqual(getRankedAlternativesFor(graphify, {}));
        const ponytail = getToolBySlug('ponytail')!;
        expect(getRankedAlternativesFor(ponytail)).toEqual(getRankedAlternativesFor(ponytail, {}));
    });

    test('Ponytail leads with the curated tools in file order, followed by its usual peers', () => {
        const ponytail = getToolBySlug('ponytail')!;
        expect(ponytail.categoryClean).toBe('Developer Productivity & Workflow');
        const curated = ['agent-skills', 'matt-pocock-skills', '100x-engineer-skill', 'modern-web-guidance', 'unslop'];
        const ranked = getRankedAlternativesFor(ponytail).map(t => t.slug);
        const usual = getRankedAlternativesFor(ponytail, {}, []).map(t => t.slug);
        expect(ranked).toEqual([...curated, ...usual.filter(slug => !curated.includes(slug))]);
    });

    test('eligible visitor picks override the curated list', () => {
        const ponytail = getToolBySlug('ponytail')!;
        const counts = { zed: 10 };
        const ranked = getRankedAlternativesFor(ponytail, counts);
        expect(ranked[0]?.slug).toBe('zed');
        expect(ranked).toEqual(getRankedAlternativesFor(ponytail, counts, []));
    });

    test('curated alternatives include active cross-category tools but skip invalid slugs and duplicates', () => {
        const ponytail = getToolBySlug('ponytail')!;
        const zed = getToolBySlug('zed')!;
        expect(zed.category).not.toBe(ponytail.category);
        const usual = getRankedAlternativesFor(ponytail, {}, []);
        const ranked = getRankedAlternativesFor(ponytail, { 'unknown-pick': 5 }, ['unknown-tool', 'ponytail', 'conductor', 'zed', 'zed']);
        expect(ranked).toEqual([zed, ...usual]);
    });

    test('why-switch copy comes only from bestFor / notIdealFor', () => {
        expect(whySwitch(makeTool('a', { bestFor: 'Teams that live in the terminal.' }))).toBe('Teams that live in the terminal.');
        expect(whySwitch(makeTool('a', null))).toBe('');
        expect(switchReason(makeTool('widget', { name: 'Widget', notIdealFor: 'Users who want a GUI.' }))).toBe('Widget is not ideal for users who want a GUI.');
        expect(switchReason(makeTool('widget', {}))).toBe('');
    });

    test('short pricing uses published amounts, preserves billing units and falls back to the model', () => {
        expect(alternativePriceLabel(makeTool('paid', { pricing: 'paid', pricingDetail: 'Paid plans start at $18.99 per user per month.' }))).toBe('From $18.99/user/mo');
        expect(alternativePriceLabel(makeTool('metered', { pricing: 'freemium', pricingDetail: 'Paid plans start at $1 per credit.' }))).toBe('From $1/credit');
        expect(alternativePriceLabel(makeTool('custom', { pricing: 'enterprise', pricingDetail: 'Contact sales for a quote.' }))).toBe('Enterprise');
        expect(alternativePriceLabel(makeTool('ambiguous', { pricing: 'freemium', pricingDetail: 'Pro ($10/month billed annually).' }))).toBe('Freemium');
        expect(alternativePriceLabel(makeTool('per-seat', { pricing: 'freemium', pricingDetail: 'Pro is $19/mo per user.' }))).toBe('Freemium');
        expect(alternativePriceLabel(makeTool('oss-model', { pricing: 'open-source' }))).toBe('Open Source');
        expect(alternativePriceLabel(makeTool('unknown', { pricing: 'unknown' }))).toBeUndefined();
        expect(alternativePriceLabel(makeTool('bare', null))).toBeUndefined();
    });

    test('short pricing does not omit annual commitments', () => {
        for (const slug of ['claude', 'emergentsh']) {
            const tool = getToolBySlug(slug)!;
            expect(alternativePriceLabel(tool)).toBe('Freemium');
        }
    });

    test('short pricing falls back for support packages and upper tiers', () => {
        for (const slug of ['ellipsis', 'ironclaw', 'gemini']) {
            expect(alternativePriceLabel(getToolBySlug(slug)!)).toBe('Freemium');
        }
    });

    test('short pricing requires evidence that a price is the lowest listed paid rate', () => {
        expect(alternativePriceLabel(makeTool('plans', {
            pricing: 'freemium',
            pricingDetail: 'Includes Pro ($10/month) and Max ($20/month).',
        }))).toBe('From $10/mo');
        expect(alternativePriceLabel(makeTool('one-plan', {
            pricing: 'freemium',
            pricingDetail: 'Pro plan costs $10/month.',
        }))).toBe('Freemium');
    });

    test('open-source pricing does not surface an old paid tier', () => {
        expect(alternativePriceLabel(makeTool('oss', {
            pricing: 'open-source',
            pricingDetail: 'Now fully open source. Previously, Pro was $30/user/month.',
        }))).toBe('Open Source');
    });

    test('the glance answer uses the top pick only and omits incomplete picks', () => {
        const source = makeTool('subject', { name: 'Widget' });
        const best = makeTool('first', { name: 'Top Pick', bestFor: '  Teams that need to work offline. ', pricing: 'open-source', pricingDetail: 'Free and open source.' });
        expect(bestAlternativeAnswer(source, best)).toBe('Best Widget alternative: Top Pick, Free · OSS, for teams that need to work offline.');
        const researchTool = makeTool('research', { pricing: 'free', bestFor: 'ML researchers.' });
        expect(bestAlternativeAnswer(source, researchTool)).toBe('Best Widget alternative: Research, Free, for ML researchers.');
        expect(bestAlternativeAnswer(source, makeTool('no-fit', { pricing: 'free' }))).toBeUndefined();
        expect(bestAlternativeAnswer(source, makeTool('no-price', { bestFor: 'Teams' }))).toBeUndefined();
        expect(bestAlternativeAnswer(source)).toBeUndefined();
    });

    test('switch guidance uses only the subject limitation and available pick best-for fields', () => {
        const subject = makeTool('subject', { notIdealFor: ' Small projects. ' });
        const pick = makeTool('pick', { name: 'Top Pick', bestFor: ' Teams with large codebases. ' });
        expect(getSwitchGuidance(subject, [pick, makeTool('blank', { bestFor: ' ' })])).toEqual({
            limitation: 'Subject is not ideal for small projects.',
            picks: [{ slug: 'pick', name: 'Top Pick', bestFor: 'Teams with large codebases.' }],
        });
        expect(getSwitchGuidance(subject, [])).toEqual({ limitation: 'Subject is not ideal for small projects.', picks: [] });
        expect(getSwitchGuidance(makeTool('bare', null), [pick])?.limitation).toBe('');
        expect(getSwitchGuidance(makeTool('bare', null), [makeTool('blank', { bestFor: ' ' })])).toBeNull();
    });
    test('open source from pricing, tags, or seed notes', () => {
        expect(openSourceLabel(makeTool('a', { pricing: 'open-source' }))).toBe('Yes');
        expect(openSourceLabel(makeTool('a', { pricing: 'free', tags: ['Open Source'] }))).toBe('Yes');
        expect(openSourceLabel(makeTool('a', null, 'Open-source (MIT) terminal agent.'))).toBe('Yes');
        expect(openSourceLabel(makeTool('a', { pricing: 'paid' }))).toBe('No');
    });

    test('SEO targets "best X alternative" and "X alternatives" within length limits', () => {
        const alts = ['cursor', 'cline', 'aider', 'zed', 'void'].map(s => makeTool(s));
        const { title, description } = buildAlternativesSeo(makeTool('opencode', { name: 'OpenCode' }), alts, 2026);
        expect(title).toBe('Best OpenCode Alternatives (2026): 5 Tools Compared');
        expect(description).toStartWith('Looking for the best OpenCode alternative? Compare Cursor, Cline, Aider and 2 more');
        expect(description.length).toBeLessThanOrEqual(155);

        const long = buildAlternativesSeo(makeTool('x', { name: 'A Very Long Product Name For Testing Titles' }), alts, 2026);
        expect(long.title.length).toBeLessThanOrEqual(65);
        expect(long.title).toContain('Alternatives');
    });

    test('real alternatives pages stay within SEO limits', () => {
        for (const tool of getAlternativesPageTools()) {
            const { title, description } = buildAlternativesSeo(tool, getAlternativesFor(tool), 2026);
            expect(title).toContain('Alternatives');
            expect(description.length).toBeLessThanOrEqual(155);
        }
    });

    test('blog cross-links match exact slugs, evergreen posts first', () => {
        const post = (id: string, body: string, tags: string[] = [], day = 1) => ({ id, body, data: { title: id, pubDate: new Date(Date.UTC(2026, 0, day)), tags } });
        const posts = [
            post('news', 'See [Aider](/tools/aider).', ['news'], 9),
            post('guide', '[Aider](/tools/aider) and [again](/tools/aider/alternatives)', [], 2),
            post('other', '[Aider desk](/tools/aider-desk)', [], 3),
            post('recent', '[Aider](/tools/aider)', [], 5),
        ];
        expect(blogPostsLinkingTo(posts, 'aider').map(p => p.id)).toEqual(['guide', 'recent', 'news']);
        expect(blogPostsLinkingTo(posts, 'aider', 1).map(p => p.id)).toEqual(['guide']);
        expect(blogPostsLinkingTo(posts, 'cursor')).toEqual([]);
    });
});
