import { describe, expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { extractNewsCitations } from '../src/lib/news-citations.js';
import {
    callLLM,
    createFrontmatter,
    dedupeResults,
    escapeMdxText,
    generateNewsPost,
    filterRecentResults,
    inspectNewsOutput,
    isQuietDayOutput,
    formatCoveredStories,
    normalizeNewsUrl,
    parseFrontmatter,
    readRecentBriefs,
    renderNewsPost,
    resolveSourceIndexes,
    sanitizeNewsText,
    slugForDate,
    validateNewsOutput,
} from './generate-news-post.js';

const result = (url, title, host = 'example.com') => ({
    url: url || `https://${host}/story`,
    title,
    text: 'A substantial report about an AI developer tool.',
});

const validOutput = {
    title: "Acme puts faster coding agents in developers' hands",
    description: "Acme ships a faster coding model, Northstar funds its developer-tools push, and Forge adds automated test repair for coding agents today.",
    leadIn: 'Three fresh moves push AI coding agents closer to the daily developer workflow.',
    items: [
        { headline: 'Acme ships a faster coding model for agents', whatHappened: 'Acme announced a coding model that runs repository agents faster. The release is available through its developer API today.', whyItMatters: 'Developers get another model option for agent workflows where execution speed affects iteration time.', sourceUrl: 'https://example.com/a', sourceName: 'Example News' },
        { headline: 'Northstar raises $40 million for AI developer tools', whatHappened: 'Northstar announced a $40 million funding round to expand its AI developer-tools team and product.', whyItMatters: 'More capital gives the team room to ship and support tools aimed at software builders.', sourceUrl: 'https://example.com/b', sourceName: 'Example News' },
        { headline: 'Forge adds test repair to its coding agent', whatHappened: 'Forge released an update that lets its coding agent inspect failing tests and propose repairs in the same workspace.', whyItMatters: 'Agents that can respond to failing tests may shorten the loop between a code change and a fix.', sourceUrl: 'https://example.com/c', sourceName: 'Example News' },
    ],
    tags: ['agents', 'coding', 'funding', 'developer-tools'],
};

test('dedupes exact URLs and near-identical stories on the same host', () => {
    const results = [
        result('https://example.com/one', 'Acme launches a coding agent'),
        result('https://example.com/one', 'Duplicate URL'),
        result('https://example.com/two', 'Acme launches a coding agent for developers'),
        result('https://other.example/two', 'Acme launches a coding agent'),
    ];
    expect(dedupeResults(results).map((item) => item.url)).toEqual([
        'https://example.com/one',
        'https://other.example/two',
    ]);
});

test('reads recent brief titles, story headings, and citations without Sources headings', () => {
    const outputDir = mkdtempSync(`${tmpdir()}/today-in-ai-recent-`);
    try {
        writeFileSync(`${outputDir}/today-in-ai-2026-08-22.mdx`, `---
title: "Yesterday's AI Brief"
description: "A brief description."
pubDate: 2026-08-22
tags: ["news"]
draft: false
featured: false
---

## Acme launches a coding agent

Details.

[Source: Acme](<https://EXAMPLE.com/acme/>)

## Sources

- [Acme](<https://EXAMPLE.com/acme/>)

## This is not a story heading
`);
        writeFileSync(`${outputDir}/today-in-ai-2026-08-20.mdx`, `---
title: "Three Days Ago's AI Brief"
description: "A brief description."
pubDate: 2026-08-20
tags: ["news"]
draft: false
featured: false
---

## Northstar raises a developer tools round

[Source: Northstar](<https://example.com/northstar/>)
`);
        writeFileSync(`${outputDir}/today-in-ai-2026-08-19.mdx`, `---
title: "Four Days Ago's AI Brief"
description: "A brief description."
pubDate: 2026-08-19
tags: ["news"]
draft: false
featured: false
---

## This story is outside the lookback

[Source: Outside](<https://example.com/outside>)
`);
        const covered = readRecentBriefs(outputDir, new Date('2026-08-23T12:00:00Z'));
        expect(covered.briefTitles).toEqual([
            { date: '2026-08-22', title: "Yesterday's AI Brief" },
            { date: '2026-08-20', title: "Three Days Ago's AI Brief" },
        ]);
        expect(covered.storyHeadings).toEqual([
            { date: '2026-08-22', heading: 'Acme launches a coding agent' },
            { date: '2026-08-20', heading: 'Northstar raises a developer tools round' },
        ]);
        expect(covered.sourceUrls).toEqual(new Set([
            'https://example.com/acme',
            'https://example.com/northstar',
        ]));
        expect(formatCoveredStories(covered)).toBe(
            'Stories already published in earlier briefs, do not repeat them:\n- 2026-08-22: Acme launches a coding agent\n- 2026-08-20: Northstar raises a developer tools round'
        );
    } finally {
        rmSync(outputDir, { recursive: true, force: true });
    }
});

test('filters recently cited URLs and near-duplicate story headlines', () => {
    const covered = {
        sourceUrls: new Set([normalizeNewsUrl('https://EXAMPLE.com/stale/')]),
        storyHeadings: [{ date: '2026-08-22', heading: 'Acme launches a coding agent' }],
    };
    const results = [
        result('https://example.com/stale', 'A new unrelated headline'),
        result('https://example.com/fresh', 'Acme launches a coding agent today'),
        result('https://example.com/new', 'Northstar raises a developer tools round'),
    ];
    expect(filterRecentResults(results, covered).map((item) => item.url)).toEqual([
        'https://example.com/new',
    ]);
});

test('resolves source indexes to result URLs without replacing explicit source URLs', () => {
    const output = {
        items: [
            { sourceIndex: 1 },
            { sourceIndex: 2, sourceUrl: 'https://explicit.example/story' },
            { sourceIndex: 3 },
        ],
    };
    const results = [
        result('https://example.com/one', 'First story'),
        result('https://example.com/two', 'Second story'),
        result('https://example.com/three', 'Third story'),
    ];

    const resolved = resolveSourceIndexes(output, results);

    expect(resolved.items).toEqual([
        { sourceIndex: 1, sourceUrl: 'https://example.com/one' },
        { sourceIndex: 2, sourceUrl: 'https://explicit.example/story' },
        { sourceIndex: 3, sourceUrl: 'https://example.com/three' },
    ]);
    expect(output.items[0]).toEqual({ sourceIndex: 1 });
    expect(resolved).not.toBe(output);
    expect(resolved.items[0]).not.toBe(output.items[0]);
});

test('reports hard validation for out-of-range and non-integer source indexes', () => {
    const results = [
        result('https://example.com/one', 'First story'),
        result('https://example.com/two', 'Second story'),
        result('https://example.com/three', 'Third story'),
    ];
    const sourceIndexes = [0, results.length + 1, 1.5];
    const output = {
        ...validOutput,
        items: validOutput.items.map((item, index) => ({
            ...item,
            sourceIndex: sourceIndexes[index],
        })),
    };

    const validation = inspectNewsOutput(output, results);

    expect(validation.hardErrors).toEqual(expect.arrayContaining([
        'items[0].sourceIndex must be an integer between 1 and 3',
        'items[1].sourceIndex must be an integer between 1 and 3',
        'items[2].sourceIndex must be an integer between 1 and 3',
    ]));
});

test('renders the none-yet covered prompt section on the first run', async () => {
    const outputDir = mkdtempSync(`${tmpdir()}/today-in-ai-covered-empty-`);
    const messages = [];
    try {
        await generateNewsPost({
            now: new Date('2026-08-23T12:00:00Z'),
            outputDir,
            searchImpl: async () => validOutput.items.map((item) => result(item.sourceUrl, item.headline)),
            llmImpl: async (request) => {
                messages.push(request);
                return validOutput;
            },
        });
        expect(messages[0].at(-1).content).toContain(
            'Stories already published in earlier briefs, do not repeat them: none yet.'
        );
    } finally {
        rmSync(outputDir, { recursive: true, force: true });
    }
});

test('reports hard validation for recently covered source URLs and brief titles', () => {
    const covered = {
        sourceUrls: new Set([normalizeNewsUrl('https://example.com/a')]),
        briefTitles: [{ date: '2026-08-22', title: validOutput.title }],
    };
    const validation = inspectNewsOutput(validOutput, validOutput.items.map((item) => result(item.sourceUrl, item.headline)), covered);
    expect(validation.hardErrors).toContain(
        'items[0].sourceUrl was already cited in a recent brief: https://example.com/a'
    );
    expect(validation.hardErrors).toContain(
        `title duplicates a recent brief title: ${validOutput.title}`
    );
});

test('includes hard duplicate-title feedback in the single retry', async () => {
    const outputDir = mkdtempSync(`${tmpdir()}/today-in-ai-covered-title-`);
    const duplicateTitle = validOutput.title;
    writeFileSync(`${outputDir}/today-in-ai-2026-08-22.mdx`, `---
title: ${JSON.stringify(duplicateTitle)}
description: "A brief description."
pubDate: 2026-08-22
tags: ["news"]
draft: false
featured: false
---

## Yesterday's story

[Source: Example News](<https://example.com/yesterday>)
`);
    const messages = [];
    const responses = [validOutput, { ...validOutput, title: 'A fresh title for today' }];
    try {
        await generateNewsPost({
            now: new Date('2026-08-23T12:00:00Z'),
            outputDir,
            searchImpl: async () => validOutput.items.map((item) => result(item.sourceUrl, item.headline)),
            llmImpl: async (request) => {
                messages.push(request);
                return responses.shift();
            },
        });
        expect(messages).toHaveLength(2);
        expect(messages[1].at(-1).content).toContain(
            `HARD: title duplicates a recent brief title: ${duplicateTitle}`
        );
    } finally {
        rmSync(outputDir, { recursive: true, force: true });
    }
});

test('rejects hallucinated source URLs and thin results', () => {
    expect(() => validateNewsOutput({ ...validOutput, items: validOutput.items.slice(0, 2) }, [])).toThrow(/between 3 and 7/);
    expect(() => validateNewsOutput(validOutput, validOutput.items.map((item) => result(item.sourceUrl, item.headline)))).not.toThrow();
    expect(() => validateNewsOutput(validOutput, [result('https://example.com/not-used', 'Other story')])).toThrow(/not present in Exa results/);
});

test('treats the exact empty-items response as a quiet day', async () => {
    expect(isQuietDayOutput({ items: [] })).toBe(true);
    expect(isQuietDayOutput({ title: 'No news', items: [] })).toBe(false);
    const result = await generateNewsPost({
        dryRun: true,
        fixture: { results: [], output: { items: [] } },
        now: new Date('2026-08-21T12:00:00Z'),
    });
    expect(result).toMatchObject({ created: false, quiet: true });
});

test('retries one live LLM response when validation fails, then recovers', async () => {
    const outputDir = mkdtempSync(`${tmpdir()}/today-in-ai-retry-`);
    const firstOutput = {
        ...validOutput,
        title: validOutput.title.padEnd(71, '!'),
    };
    const responses = [firstOutput, validOutput];
    const messages = [];
    try {
        const generated = await generateNewsPost({
            now: new Date('2026-08-21T12:00:00Z'),
            outputDir,
            searchImpl: async () => validOutput.items.map((item) => result(item.sourceUrl, item.headline)),
            llmImpl: async (request) => {
                messages.push(request);
                return responses.shift();
            },
        });
        expect(generated.created).toBe(true);
        expect(messages).toHaveLength(2);
        expect(messages[1].at(-1).content).toContain('SOFT: title exceeds soft target of 70 characters');
    } finally {
        rmSync(outputDir, { recursive: true, force: true });
    }
});

test('publishes with a warning after the single retry still has a soft violation', async () => {
    const outputDir = mkdtempSync(`${tmpdir()}/today-in-ai-retry-`);
    const invalidOutput = {
        ...validOutput,
        title: validOutput.title.padEnd(71, '!'),
    };
    let calls = 0;
    const warnings = [];
    const originalWarn = console.warn;
    console.warn = (message) => warnings.push(message);
    try {
        const generated = await generateNewsPost({
            now: new Date('2026-08-21T12:00:00Z'),
            outputDir,
            searchImpl: async () => validOutput.items.map((item) => result(item.sourceUrl, item.headline)),
            llmImpl: async () => {
                calls++;
                return invalidOutput;
            },
        });
        expect(generated.created).toBe(true);
        expect(calls).toBe(2);
        expect(warnings).toHaveLength(1);
        expect(warnings[0]).toContain('SOFT validation warnings');
        expect(warnings[0]).toContain('title exceeds soft target of 70 characters');
    } finally {
        console.warn = originalWarn;
        rmSync(outputDir, { recursive: true, force: true });
    }
});

test('retries an over-target description and publishes after a soft-only retry failure', async () => {
    const outputDir = mkdtempSync(`${tmpdir()}/today-in-ai-description-`);
    const longDescriptionOutput = { ...validOutput, description: 'x'.repeat(161) };
    const responses = [longDescriptionOutput, longDescriptionOutput];
    const messages = [];
    const warnings = [];
    const originalWarn = console.warn;
    console.warn = (message) => warnings.push(message);
    try {
        const generated = await generateNewsPost({
            now: new Date('2026-08-21T12:00:00Z'),
            outputDir,
            searchImpl: async () => validOutput.items.map((item) => result(item.sourceUrl, item.headline)),
            llmImpl: async (request) => {
                messages.push(request);
                return responses.shift();
            },
        });
        expect(generated.created).toBe(true);
        expect(messages).toHaveLength(2);
        expect(messages[1].at(-1).content).toContain('SOFT: description exceeds soft target of 160 characters');
        expect(warnings).toHaveLength(1);
        expect(warnings[0]).toContain('description exceeds soft target of 160 characters');
    } finally {
        console.warn = originalWarn;
        rmSync(outputDir, { recursive: true, force: true });
    }
});

test('publishes an over-target headline after the single retry with a soft warning', async () => {
    const outputDir = mkdtempSync(`${tmpdir()}/today-in-ai-headline-`);
    const longHeadlineOutput = {
        ...validOutput,
        items: validOutput.items.map((item, index) =>
            index === 0 ? { ...item, headline: item.headline.padEnd(72, '!') } : item
        ),
    };
    const responses = [longHeadlineOutput, longHeadlineOutput];
    const warnings = [];
    let calls = 0;
    const originalWarn = console.warn;
    console.warn = (message) => warnings.push(message);
    try {
        const generated = await generateNewsPost({
            now: new Date('2026-08-21T12:00:00Z'),
            outputDir,
            searchImpl: async () => validOutput.items.map((item) => result(item.sourceUrl, item.headline)),
            llmImpl: async () => {
                calls++;
                return responses.shift();
            },
        });
        expect(generated.created).toBe(true);
        expect(calls).toBe(2);
        expect(warnings).toHaveLength(1);
        expect(warnings[0]).toContain('SOFT validation warnings');
        expect(warnings[0]).toContain('items[0].headline exceeds soft target of 70 characters');
    } finally {
        console.warn = originalWarn;
        rmSync(outputDir, { recursive: true, force: true });
    }
});

test('publishes a short description without enforcing the removed lower bound', async () => {
    const outputDir = mkdtempSync(`${tmpdir()}/today-in-ai-short-description-`);
    const shortDescriptionOutput = { ...validOutput, description: 'x'.repeat(100) };
    let calls = 0;
    try {
        const generated = await generateNewsPost({
            now: new Date('2026-08-21T12:00:00Z'),
            outputDir,
            searchImpl: async () => validOutput.items.map((item) => result(item.sourceUrl, item.headline)),
            llmImpl: async () => {
                calls++;
                return shortDescriptionOutput;
            },
        });
        expect(generated.created).toBe(true);
        expect(calls).toBe(1);
        expect(inspectNewsOutput(shortDescriptionOutput, validOutput.items).softWarnings).toEqual([]);
    } finally {
        rmSync(outputDir, { recursive: true, force: true });
    }
});

test('generates Sources links from LLM source indexes', async () => {
    const outputDir = mkdtempSync(`${tmpdir()}/today-in-ai-source-index-`);
    const results = [
        result('https://news.example/first-story', 'First unique AI story'),
        result('https://news.example/second-story', 'Second unique AI story'),
        result('https://news.example/third-story', 'Third unique AI story'),
    ];
    const output = {
        ...validOutput,
        items: validOutput.items.map((item, index) => {
            const { sourceUrl, ...withoutSourceUrl } = item;
            return { ...withoutSourceUrl, sourceIndex: index + 1 };
        }),
    };
    try {
        const generated = await generateNewsPost({
            dryRun: true,
            now: new Date('2026-08-21T12:00:00Z'),
            outputDir,
            searchImpl: async () => results,
            llmImpl: async () => output,
        });

        const sourcesSection = generated.post.split('\n## Sources\n')[1];
        expect(sourcesSection).toContain('- [Example News](<https://news.example/first-story>)');
        expect(sourcesSection).toContain('- [Example News](<https://news.example/second-story>)');
        expect(sourcesSection).toContain('- [Example News](<https://news.example/third-story>)');
    } finally {
        rmSync(outputDir, { recursive: true, force: true });
    }
});

test('aborts hard source URL failures after one retry', async () => {
    const outputDir = mkdtempSync(`${tmpdir()}/today-in-ai-hard-source-`);
    const invalidOutput = {
        ...validOutput,
        items: validOutput.items.map((item, index) =>
            index === 0 ? { ...item, sourceUrl: 'https://hallucinated.example/story' } : item
        ),
    };
    let calls = 0;
    try {
        await expect(generateNewsPost({
            now: new Date('2026-08-21T12:00:00Z'),
            outputDir,
            searchImpl: async () => validOutput.items.map((item) => result(item.sourceUrl, item.headline)),
            llmImpl: async () => {
                calls++;
                return invalidOutput;
            },
        })).rejects.toThrow(/HARD validation failed.*not present in Exa results/s);
        expect(calls).toBe(2);
    } finally {
        rmSync(outputDir, { recursive: true, force: true });
    }
});

test('escapes MDX expression and HTML delimiters', () => {
    expect(escapeMdxText('use {value} <Component> & compare')).toBe('use &#123;value&#125; &lt;Component&gt; &amp; compare');
    const post = renderNewsPost({
        ...validOutput,
        items: validOutput.items.map((item) => ({ ...item, headline: 'Safe {headline} <tag>' })),
    }, '2026-08-21');
    expect(post).toContain('This brief covers AI news from 2026-08-21 UTC.');
    expect(post).toContain('## Safe &#123;headline&#125; &lt;tag&gt;');
    expect(post).not.toContain('## Safe {headline}');
});

test('sanitizes dash punctuation without changing hyphens, URLs, or slugs', () => {
    expect(sanitizeNewsText('Models — for builders')).toBe('Models, for builders');
    expect(sanitizeNewsText('Model versions 1–3')).toBe('Model versions 1 to 3');
    expect(sanitizeNewsText('Use ai-tools, https://example.com/a-b, and today-in-ai')).toBe(
        'Use ai-tools, https://example.com/a-b, and today-in-ai'
    );
    expect(sanitizeNewsText('Models —, — ship')).toBe('Models, ship');
    expect(sanitizeNewsText('Models —. Ship')).toBe('Models. Ship');
});

test('soft-validates dashes and sanitizes them from rendered MDX', async () => {
    const outputDir = mkdtempSync(`${tmpdir()}/today-in-ai-dashes-`);
    const dashedOutput = {
        ...validOutput,
        title: 'Primary model release — now available',
        description: 'Builders can use model versions 1–3 in production workflows.',
        leadIn: 'Today brings practical updates — for teams shipping AI products.',
        items: validOutput.items.map((item, index) => index === 0 ? {
            ...item,
            headline: 'Acme ships model updates — faster',
            whatHappened: 'Acme released versions 1–3 — with expanded API access.',
            whyItMatters: 'Teams can test more capable models — without changing providers.',
            sourceName: 'Example News — Wire',
        } : item),
    };
    const responses = [dashedOutput, dashedOutput];
    const warnings = [];
    let calls = 0;
    const originalWarn = console.warn;
    console.warn = (message) => warnings.push(message);
    try {
        const generated = await generateNewsPost({
            now: new Date('2026-08-21T12:00:00Z'),
            outputDir,
            searchImpl: async () => validOutput.items.map((item) => result(item.sourceUrl, item.headline)),
            llmImpl: async () => {
                calls++;
                return responses.shift();
            },
        });
        expect(generated.created).toBe(true);
        expect(calls).toBe(2);
        expect(warnings).toHaveLength(1);
        expect(warnings[0]).toContain('SOFT validation warnings');
        expect(generated.post).not.toMatch(/[–—]/);
        expect(generated.post).toContain('versions 1 to 3');
        expect(generated.post).toContain('Acme ships model updates, faster');
        expect(generated.post).toContain('Example News, Wire');
        expect(generated.post).toContain('https://example.com/a');
    } finally {
        console.warn = originalWarn;
        rmSync(outputDir, { recursive: true, force: true });
    }
});

test('renders one ordered Sources entry per unique URL', () => {
    const output = {
        ...validOutput,
        items: [
            { ...validOutput.items[0], sourceName: 'First Publication' },
            { ...validOutput.items[1], sourceUrl: validOutput.items[0].sourceUrl, sourceName: 'Second Publication' },
            { ...validOutput.items[2], sourceName: 'Third Publication' },
        ],
    };
    const post = renderNewsPost(output, '2026-08-21');
    const sourcesSection = post.split('\n## Sources\n')[1];
    expect(sourcesSection).toContain('- [First Publication](<https://example.com/a>)');
    expect(sourcesSection).not.toContain('Second Publication');
    expect(sourcesSection).toContain('- [Third Publication](<https://example.com/c>)');
    expect(sourcesSection.match(/https:\/\/example\.com\/[abc]/g)).toEqual([
        'https://example.com/a',
        'https://example.com/c',
    ]);
});

test('dedupes NewsArticle citations from repeated per-item source links', () => {
    const output = {
        ...validOutput,
        items: [
            validOutput.items[0],
            { ...validOutput.items[1], sourceUrl: validOutput.items[0].sourceUrl },
            validOutput.items[2],
        ],
    };
    const post = renderNewsPost(output, '2026-08-21');
    expect(extractNewsCitations(post)).toEqual([
        'https://example.com/a',
        'https://example.com/c',
    ]);
});

test('generates and parses the dated slug/frontmatter', () => {
    expect(slugForDate('2026-08-21')).toBe('today-in-ai-2026-08-21');
    const frontmatter = createFrontmatter(validOutput, '2026-08-21');
    expect(parseFrontmatter(`${frontmatter}\n\nBody\n`).tags).toContain('news');
});

describe('callLLM resilience', () => {
    const messages = [{ role: 'user', content: 'test' }];

    test('retries empty LLM responses and succeeds on a later attempt', async () => {
        let calls = 0;
        const delays = [];
        const fetchImpl = async () => {
            calls++;
            if (calls === 1) {
                return new Response(JSON.stringify({
                    choices: [{ finish_reason: 'length', message: { content: '', reasoning_content: 'thinking...' } }],
                    usage: { prompt_tokens: 100, completion_tokens: 4096 },
                }), { status: 200 });
            }
            return new Response(JSON.stringify({
                choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({ items: [] }) } }],
            }), { status: 200 });
        };

        const out = await callLLM(messages, {
            fetchImpl,
            maxAttempts: 3,
            retryDelayMs: 50,
            sleepImpl: async (ms) => { delays.push(ms); },
        });
        expect(out).toEqual({ items: [] });
        expect(calls).toBe(2);
        expect(delays).toEqual([50]);
    });

    test('includes finish_reason, reasoning_chars and token counts when all attempts return empty content', async () => {
        let calls = 0;
        const fetchImpl = async () => {
            calls++;
            return new Response(JSON.stringify({
                choices: [{ finish_reason: 'length', message: { content: null, reasoning_content: 'abcdef' } }],
                usage: { prompt_tokens: 250, completion_tokens: 8192 },
            }), { status: 200 });
        };

        await expect(callLLM(messages, {
            fetchImpl,
            maxAttempts: 2,
            retryDelayMs: 10,
            sleepImpl: async () => {},
        })).rejects.toThrow('LLM returned empty response (finish_reason=length, reasoning_chars=6, completion_tokens=8192, prompt_tokens=250)');
        expect(calls).toBe(2);
    });

    test('aborts stalled requests on timeout and retries', async () => {
        let calls = 0;
        const fetchImpl = async (_url, { signal }) => {
            calls++;
            if (calls === 1) {
                return new Promise((_resolve, reject) => {
                    signal.addEventListener('abort', () => {
                        const err = new Error('aborted');
                        err.name = 'AbortError';
                        reject(err);
                    });
                });
            }
            return new Response(JSON.stringify({
                choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({ ok: true }) } }],
            }), { status: 200 });
        };

        const out = await callLLM(messages, {
            fetchImpl,
            timeoutMs: 25,
            maxAttempts: 2,
            retryDelayMs: 10,
            sleepImpl: async () => {},
        });
        expect(out).toEqual({ ok: true });
        expect(calls).toBe(2);
    });

    test('does not retry non-retryable 4xx errors', async () => {
        let calls = 0;
        const fetchImpl = async () => {
            calls++;
            return new Response('unauthorized', { status: 401 });
        };

        await expect(callLLM(messages, {
            fetchImpl,
            maxAttempts: 3,
            retryDelayMs: 10,
            sleepImpl: async () => {},
        })).rejects.toThrow('LLM API 401: unauthorized');
        expect(calls).toBe(1);
    });

    test('does not retry or misreport a 401 when its response body stalls past timeout', async () => {
        let calls = 0;
        const fetchImpl = async (_url, { signal }) => {
            calls++;
            return {
                ok: false,
                status: 401,
                text: () => new Promise((_resolve, reject) => {
                    signal.addEventListener('abort', () => {
                        const err = new Error('aborted');
                        err.name = 'AbortError';
                        reject(err);
                    });
                }),
            };
        };

        await expect(callLLM(messages, {
            fetchImpl,
            timeoutMs: 25,
            maxAttempts: 3,
            retryDelayMs: 10,
            sleepImpl: async () => {},
        })).rejects.toThrow('LLM API 401: (response body timed out)');
        expect(calls).toBe(1);
    });
});
