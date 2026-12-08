import { describe, expect, test } from 'bun:test';
import { extractBlogFaqs, remarkBlogSections } from '../../remark-blog-sections.mjs';

const text = (value: string) => ({ type: 'text', value });
const heading = (depth: number, value: string) => ({ type: 'heading', depth, children: [text(value)] });
const paragraph = (...children: object[]) => ({ type: 'paragraph', children });

function run(children: object[], path = 'post.mdx', value = '') {
    const file = { path, value, data: { astro: { frontmatter: {} } } };
    remarkBlogSections()({ children }, file);
    return { children, frontmatter: file.data.astro.frontmatter };
}

describe('blog sections remark plugin', () => {
    test('generates FAQPage from visible heading-based and bold questions', () => {
        const { frontmatter } = run([
            heading(2, 'FAQ'),
            heading(3, 'Is it available?'),
            paragraph(text('Yes. See '), { type: 'link', children: [text('the docs')] }, text('.')),
            paragraph(text('It is free to try.')),
            paragraph({ type: 'strong', children: [text('Is it hosted?')] }, text(' Not yet.')),
            heading(3, 'Who can use it?'),
            heading(2, 'Sources'),
            paragraph(text('Not an answer.')),
        ]);
        expect(frontmatter).toEqual({
            faqPage: {
                '@type': 'FAQPage',
                mainEntity: [
                    {
                        '@type': 'Question',
                        name: 'Is it available?',
                        acceptedAnswer: { '@type': 'Answer', text: 'Yes. See the docs.\n\nIt is free to try.' },
                    },
                    {
                        '@type': 'Question',
                        name: 'Is it hosted?',
                        acceptedAnswer: { '@type': 'Answer', text: 'Not yet.' },
                    },
                ],
            },
        });
        expect(run([heading(2, 'Sources'), paragraph(text('Just sources.'))]).frontmatter).toEqual({});
    });

    test('keeps a standalone closing note after a thematic break out of the final FAQ answer', () => {
        expect(extractBlogFaqs([
            heading(2, 'FAQ'),
            paragraph({ type: 'strong', children: [text('Which tool should I use?')] }, text(' It depends.')),
            paragraph(text('Choose based on your workflow.')),
            { type: 'thematicBreak' },
            paragraph({ type: 'emphasis', children: [text('See our directory for more tools.')] }),
        ])).toEqual([{
            question: 'Which tool should I use?',
            answer: 'It depends.\n\nChoose based on your workflow.',
        }]);
    });

    test('wraps only the alternatives comparison table with reusable source Markdown', () => {
        const source = 'Intro\n| Tool | Fit |\n| --- | --- |\n| [Example](/tools/example) | \\| text |\n';
        const first = source.indexOf('[Example]');
        const last = source.indexOf(')', first) + 1;
        const table = {
            type: 'table',
            position: { start: { offset: source.indexOf('|') }, end: { offset: source.length - 1 } },
            children: [{
                type: 'tableRow',
                children: [{
                    type: 'link',
                    url: '/tools/example',
                    position: { start: { offset: first }, end: { offset: last } },
                }],
            }],
        };
        const nodes = [table, heading(2, 'Side-by-side comparison'), paragraph(text('Intro')), table];
        const { children } = run(nodes, 'sample-alternatives.mdx', source);
        expect(children[0]).toBe(table);
        expect(children[3]).toEqual({
            type: 'mdxJsxFlowElement',
            name: 'ComparisonTable',
            attributes: [{
                type: 'mdxJsxAttribute',
                name: 'markdown',
                value: '| Tool | Fit |\n| --- | --- |\n| [Example](https://ai.dosa.dev/tools/example) | \\| text |',
            }],
            children: [table],
        });
        expect(run([heading(2, 'Side-by-side comparison'), table], 'other.mdx', source).children[1]).toBe(table);
    });
});
