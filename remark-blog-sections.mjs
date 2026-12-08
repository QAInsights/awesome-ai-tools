import { toString } from 'mdast-util-to-string';

function visibleText(node) {
    return toString(node, { includeHtml: false }).replace(/\s+/g, ' ').trim();
}

export function extractBlogFaqs(nodes) {
    const start = nodes.findIndex(node =>
        node.type === 'heading' && /^(FAQs?|Frequently Asked Questions)$/i.test(visibleText(node)));
    if (start < 0) return [];

    const faqs = [];
    const sectionDepth = nodes[start].depth;
    let question = '';
    let answer = [];
    function save() {
        if (question && answer.length) faqs.push({ question, answer: answer.join('\n\n') });
        answer = [];
    }

    for (const node of nodes.slice(start + 1)) {
        if (node.type === 'thematicBreak') break;
        if (node.type === 'heading' && node.depth <= sectionDepth) break;
        const first = node.type === 'paragraph' ? node.children[0] : undefined;
        if (node.type === 'heading') {
            save();
            question = visibleText(node);
        } else if (first?.type === 'strong' && visibleText(first).endsWith('?')) {
            save();
            question = visibleText(first);
            const text = visibleText(node.children.slice(1));
            if (text) answer.push(text);
        } else if (question) {
            const text = visibleText(node);
            if (text) answer.push(text);
        }
    }
    save();
    return faqs;
}

function tableMarkdown(table, source) {
    const { start, end } = table.position;
    let markdown = source.slice(start.offset, end.offset);
    const links = [];

    function collect(node) {
        if (node.type === 'link' && /^\/(?!\/)/.test(node.url)) links.push(node);
        node.children?.forEach(collect);
    }
    collect(table);

    for (const link of links.reverse()) {
        const first = link.position.start.offset - start.offset;
        const last = link.position.end.offset - start.offset;
        const original = markdown.slice(first, last);
        const absolute = original.replace(/(\]\(\s*<?)\//, '$1https://ai.dosa.dev/');
        markdown = markdown.slice(0, first) + absolute + markdown.slice(last);
    }
    return markdown;
}

export function remarkBlogSections() {
    return (tree, file) => {
        const nodes = tree.children;
        const faqs = extractBlogFaqs(nodes);
        if (faqs.length) {
            file.data.astro.frontmatter.faqPage = {
                '@type': 'FAQPage',
                mainEntity: faqs.map(({ question, answer }) => ({
                    '@type': 'Question',
                    name: question,
                    acceptedAnswer: { '@type': 'Answer', text: answer },
                })),
            };
        }

        if (!file.path?.endsWith('-alternatives.mdx')) return;
        const headingIndex = nodes.findIndex(node =>
            node.type === 'heading' && node.depth === 2 && visibleText(node) === 'Side-by-side comparison');
        if (headingIndex < 0) return;
        for (let index = headingIndex + 1; index < nodes.length; index++) {
            const node = nodes[index];
            if (node.type === 'heading') break;
            if (node.type !== 'table' || !node.position) continue;
            nodes[index] = {
                type: 'mdxJsxFlowElement',
                name: 'ComparisonTable',
                attributes: [{
                    type: 'mdxJsxAttribute',
                    name: 'markdown',
                    value: tableMarkdown(node, String(file.value)),
                }],
                children: [node],
            };
            break;
        }
    };
}
