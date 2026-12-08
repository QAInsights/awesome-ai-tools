/**
 * Markdown rendition of a blog / Today in AI post.
 *
 * Shared by the "Copy for LLM" button on /blog/[id] and the /blog/[id].md
 * mirror so both always emit identical text for LLM and answer-engine use.
 */
export const keyFactLabels = {
  changed: 'What changed',
  unchanged: "What hasn't",
  switch: 'Who should switch',
} as const;

type KeyFact = { date: string; text: string; source: string };
export type KeyFacts = Record<keyof typeof keyFactLabels, KeyFact>;
export const keyFactKeys = ['changed', 'unchanged', 'switch'] as const;

export interface MarkdownPost {
  id: string;
  body?: string;
  data: {
    title: string;
    description: string;
    pubDate: Date;
    author: string;
    keyFacts?: KeyFacts;
  };
}

const SITE = 'https://ai.dosa.dev';

export function postUrl(id: string): string {
  return `${SITE}/blog/${id}`;
}

export function postMarkdown(post: MarkdownPost): string {
  const { title, description, pubDate, author, keyFacts } = post.data;
  return [
    `# ${title}`,
    '',
    `> ${description}`,
    '',
    `Source: ${postUrl(post.id)}`,
    `Published: ${pubDate.toISOString().slice(0, 10)}`,
    `Author: ${author}`,
    '',
    '---',
    '',
    ...(keyFacts ? [
      '## Key facts',
      '',
      ...keyFactKeys.map(key => {
        const { date, text, source } = keyFacts[key];
        return `- **${keyFactLabels[key]}:** ${text} [Source, ${date}](${source})`;
      }),
      '',
    ] : []),
    post.body?.trim() ?? '',
  ].join('\n');
}
