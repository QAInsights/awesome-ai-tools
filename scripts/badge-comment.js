/**
 * Builds the maker-badge comment posted on approved tool submission issues.
 *
 * Reads ISSUE_DATA (the parse step's jsonString, keys like "tool-name"),
 * resolves the tool's slug from data/slugs.json (already regenerated
 * upstream), and writes the comment body to the file named by argv[2].
 * Exits 0 without writing when no slug resolves so the caller can skip
 * the comment step.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { slugify } from '../js/parser.js';
import { buildBadgeSnippets, buildMakerShareKit } from '../src/lib/maker-kit.js';

export function buildBadgeComment({ name, slug }) {
    const featured = buildBadgeSnippets(slug, 'featured');
    const compact = buildBadgeSnippets(slug, 'compact');
    const kit = buildMakerShareKit({ name, slug });
    return `🎉 **${name}** has been approved and will appear at ${kit.toolUrl} once the PR merges.

Are you the maker? Add a Featured badge to your GitHub README or docs — it links back to your tool page:

**Compact README pill (28px):**
\`\`\`markdown
${compact.markdown}
\`\`\`

**Featured card (44px):**
\`\`\`markdown
${featured.markdown}
\`\`\`

**HTML:**
\`\`\`html
${featured.html}
\`\`\`

- Dark, light & compact previews + reStructuredText: ${kit.badgePageUrl}
- Social preview card (OG image): ${kit.ogImageUrl}
- Share your listing: [Post on X](${kit.xUrl}) · [Share on LinkedIn](${kit.linkedInUrl})
- Need to update pricing or details later? [Request a listing update](${kit.updateIssueUrl})`;
}

export function resolveToolSlug(name, slugs) {
    const entry = slugs.find(t => (t.name ?? '').toLowerCase() === name.toLowerCase());
    return entry?.slug ?? slugify(name);
}

function main() {
    const outPath = process.argv[2];
    if (!outPath) {
        console.error('Usage: node scripts/badge-comment.js <output-file>');
        process.exit(1);
    }

    let issue;
    try {
        issue = JSON.parse(process.env.ISSUE_DATA ?? '{}');
    } catch {
        console.error('ISSUE_DATA is not valid JSON');
        process.exit(0);
    }
    const name = (issue['tool-name'] ?? issue.tool_name ?? '').trim();
    if (!name) {
        console.log('No tool name in ISSUE_DATA - skipping badge comment');
        process.exit(0);
    }

    let slugs = [];
    try {
        slugs = JSON.parse(readFileSync('data/slugs.json', 'utf8'));
    } catch { /* slug catalog optional */ }

    const slug = resolveToolSlug(name, slugs);
    if (!slug) {
        console.log(`No slug resolved for "${name}" - skipping badge comment`);
        process.exit(0);
    }

    writeFileSync(outPath, `${buildBadgeComment({ name, slug })}\n`);
    console.log(`Badge comment written to ${outPath} for ${name} (${slug})`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    main();
}
