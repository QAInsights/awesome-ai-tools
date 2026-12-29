import { resolveRenamedSlug } from '../../js/renamed-slugs.js';

const TOOL_LINK = /(?:\]\(\s*|href=["'])(?:https:\/\/(?:www\.)?ai\.dosa\.dev)?\/tools\/([a-z0-9._-]+)/gi;

/** Tools a blog post is about: frontmatter `tools` when set, otherwise its /tools/ links in order. */
export function getPostTools<T extends { slug: string }>(body: string, catalog: T[], override?: string[], limit = 6): T[] {
    const bySlug = new Map(catalog.map(tool => [tool.slug, tool]));
    const slugs = override ?? [...body.replace(/```[\s\S]*?```|`[^`\n]*`/g, ' ').matchAll(TOOL_LINK)].map(match => match[1]!);
    return [...new Set(slugs.map(resolveRenamedSlug))].flatMap(slug => bySlug.get(slug) ?? []).slice(0, limit);
}
