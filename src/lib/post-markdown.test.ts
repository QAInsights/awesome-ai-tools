import { describe, expect, test } from 'bun:test';
import { postMarkdown, postUrl } from './post-markdown';

const post = {
  id: 'hello-world',
  body: '\n\nBody paragraph.\n',
  data: {
    title: 'Hello World',
    description: 'A short summary.',
    pubDate: new Date('2026-10-17T04:30:00Z'),
    author: 'Dosa AI Tools',
  },
};

describe('post-markdown', () => {
  test('builds the canonical post URL', () => {
    expect(postUrl('hello-world')).toBe('https://ai.dosa.dev/blog/hello-world');
  });

  test('renders title, summary, source, date, author and trimmed body', () => {
    expect(postMarkdown(post)).toBe([
      '# Hello World',
      '',
      '> A short summary.',
      '',
      'Source: https://ai.dosa.dev/blog/hello-world',
      'Published: 2026-10-17',
      'Author: Dosa AI Tools',
      '',
      '---',
      '',
      'Body paragraph.',
    ].join('\n'));
  });

  test('tolerates a missing body', () => {
    expect(postMarkdown({ ...post, body: undefined }).endsWith('---\n\n')).toBe(true);
  });

  test('includes the same dated, sourced key facts before the body when present', () => {
    const fact = { date: '2026-12-02', text: 'Stays open source.', source: 'https://example.com/announcement' };
    const markdown = postMarkdown({
      ...post,
      data: { ...post.data, keyFacts: { changed: fact, unchanged: fact, switch: fact } },
    });
    expect(markdown.split('---\n\n')[1]).toBe([
      '## Key facts',
      '',
      '- **What changed:** Stays open source. [Source, 2026-12-02](https://example.com/announcement)',
      "- **What hasn't:** Stays open source. [Source, 2026-12-02](https://example.com/announcement)",
      '- **Who should switch:** Stays open source. [Source, 2026-12-02](https://example.com/announcement)',
      '',
      'Body paragraph.',
    ].join('\n'));
  });
});
